/**
 * Authorization invariants, checked by reading the controllers' source. Every route is authenticated by default
 * (global JwtAuthGuard); this test guarantees the exceptions are deliberate and that role rules cannot silently regress.
 * Print the full matrix with:  npm run audit:routes
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

export interface Route {
  method: string;
  path: string;
  isPublic: boolean;
  roles: string[];
  throttled: boolean;
  file: string;
}

const HTTP = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete']);

function listControllers(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listControllers(p) : e.name.endsWith('.controller.ts') ? [p] : [];
  });
}

const str = (n: ts.Expression | undefined): string | undefined => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined);

function decorators(node: ts.Node): { name: string; args: readonly ts.Expression[] }[] {
  return (ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : []).flatMap((d) => {
    const e = d.expression;
    if (ts.isCallExpression(e)) return [{ name: e.expression.getText(), args: e.arguments }];
    return [{ name: e.getText(), args: [] as readonly ts.Expression[] }];
  });
}

const roleNames = (args: readonly ts.Expression[]) => args.map((a) => a.getText().split('.').pop() as string);

export function auditControllers(root: string): Route[] {
  const routes: Route[] = [];
  for (const file of listControllers(root)) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true);
    sf.forEachChild((cls) => {
      if (!ts.isClassDeclaration(cls)) return;
      const classDecs = decorators(cls);
      const ctrl = classDecs.find((d) => d.name === 'Controller');
      if (!ctrl) return;
      let base = str(ctrl.args[0]) ?? '';
      const opts = ctrl.args[0];
      if (opts && ts.isObjectLiteralExpression(opts)) {
        const p = opts.properties.find((x): x is ts.PropertyAssignment => ts.isPropertyAssignment(x) && x.name.getText() === 'path');
        base = str(p?.initializer) ?? '';
      }
      const classRoles = classDecs.find((d) => d.name === 'Roles');
      const classPublic = classDecs.some((d) => d.name === 'Public');

      for (const m of cls.members) {
        if (!ts.isMethodDeclaration(m)) continue;
        const decs = decorators(m);
        const http = decs.find((d) => HTTP.has(d.name));
        if (!http) continue;
        const handlerRoles = decs.find((d) => d.name === 'Roles');
        routes.push({
          method: http.name.toUpperCase(),
          path: '/' + [base, str(http.args[0]) ?? ''].filter(Boolean).join('/'),
          isPublic: classPublic || decs.some((d) => d.name === 'Public'),
          roles: roleNames((handlerRoles ?? classRoles)?.args ?? []),
          throttled: decs.some((d) => d.name === 'Throttle' || d.name === 'SkipThrottle'),
          file: path.relative(root, file),
        });
      }
    });
  }
  return routes;
}

/** Public endpoints that change state, and why each is acceptable. Anything else must not be public. */
const PUBLIC_MUTATIONS = new Set(['POST /auth/register', 'POST /auth/login', 'POST /auth/refresh', 'POST /auth/logout', 'POST /analytics/events']);
const CUSTOMER_ONLY = ['/favorites', '/saved-shops', '/reports'];

export function violations(routes: Route[]): string[] {
  const out: string[] = [];
  for (const r of routes) {
    const id = `${r.method} ${r.path}`;
    const only = (role: string) => r.roles.length === 1 && r.roles[0] === role;
    if (r.path.startsWith('/admin') && (r.isPublic || !only('ADMIN'))) out.push(`${id}: admin route must be ADMIN-only and not public`);
    if (r.path.startsWith('/seller') && (r.isPublic || !only('SELLER'))) out.push(`${id}: seller route must be SELLER-only and not public`);
    if (CUSTOMER_ONLY.some((p) => r.path.startsWith(p)) && (r.isPublic || !only('CUSTOMER'))) out.push(`${id}: must be CUSTOMER-only`);
    if (r.isPublic && r.roles.length > 0) out.push(`${id}: cannot be both public and role-restricted`);
    if (r.isPublic && r.method !== 'GET' && !PUBLIC_MUTATIONS.has(id)) out.push(`${id}: unexpected public state-changing route`);
    if (r.isPublic && r.method !== 'GET' && id !== 'POST /auth/logout' && !r.throttled) out.push(`${id}: public state-changing route needs its own rate limit`);
    // Identity always comes from the token. Only admins may name another user in a URL.
    if (!r.path.startsWith('/admin') && /:(userId|ownerId|sellerId)\b/.test(r.path)) out.push(`${id}: identity must not come from the URL`);
  }
  return out;
}

describe('route authorization audit', () => {
  const routes = auditControllers(path.join(__dirname, '..', 'modules'));

  it('found the application routes (guards against the parser silently finding none)', () => {
    expect(routes.length).toBeGreaterThan(80);
    expect(routes.some((r) => r.path === '/auth/login' && r.isPublic)).toBe(true);
    expect(routes.some((r) => r.path === '/admin/sellers/:id/approve' && r.roles.join() === 'ADMIN')).toBe(true);
  });

  it('has no authorization violations', () => {
    expect(violations(routes)).toEqual([]);
  });

  it('only exposes the expected set of public routes', () => {
    const publicRoutes = routes.filter((r) => r.isPublic).map((r) => `${r.method} ${r.path}`).sort();
    expect(publicRoutes).toEqual([
      'GET /banners', 'GET /categories', 'GET /collections', 'GET /health', 'GET /products', 'GET /search', 'GET /search/suggest',
      'GET /shops', 'GET /shops/:slug', 'GET /shops/:slug/products', 'GET /shops/:slug/products/:productSlug',
      'POST /analytics/events', 'POST /auth/login', 'POST /auth/logout', 'POST /auth/refresh', 'POST /auth/register',
    ].sort());
  });

  it('detects a violation when a route is opened up (the audit itself works)', () => {
    const bad: Route = { method: 'POST', path: '/admin/sellers/:id/approve', isPublic: true, roles: [], throttled: false, file: 'x' };
    expect(violations([bad]).length).toBeGreaterThan(0);
    const wrongRole: Route = { method: 'GET', path: '/seller/dashboard', isPublic: false, roles: ['CUSTOMER'], throttled: false, file: 'x' };
    expect(violations([wrongRole]).length).toBe(1);
  });

  if (process.env.PRINT_ROUTES) {
    it('prints the route matrix', () => {
      console.table(routes.map((r) => ({ route: `${r.method} ${r.path}`, access: r.isPublic ? 'PUBLIC' : r.roles.join('|') || 'any logged-in user' })));
    });
  }
});
