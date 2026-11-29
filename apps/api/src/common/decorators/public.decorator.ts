import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
/** Routes are authenticated by default. Mark a handler @Public() to opt out. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
