/** Error thrown for every non-2xx API response. `code` is the stable machine-readable value from the API. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'شماره موبایل / ایمیل یا رمز عبور درست نیست.',
  ALREADY_REGISTERED: 'این شماره موبایل یا ایمیل قبلاً ثبت شده است.',
  ACCOUNT_SUSPENDED: 'حساب کاربری شما مسدود شده است.',
  RATE_LIMITED: 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.',
  VALIDATION_FAILED: 'اطلاعات واردشده معتبر نیست.',
  UNAUTHORIZED: 'برای ادامه ابتدا وارد حساب خود شوید.',
  TOKEN_EXPIRED: 'نشست شما منقضی شده است. دوباره وارد شوید.',
  PRODUCT_NOT_FOUND: 'این محصول دیگر در دسترس نیست.',
  SHOP_NOT_FOUND: 'این فروشگاه دیگر در دسترس نیست.',
  FAVORITES_LIMIT: 'به حداکثر تعداد محصولات ذخیره‌شده رسیده‌اید.',
  SAVED_SHOPS_LIMIT: 'به حداکثر تعداد فروشگاه‌های ذخیره‌شده رسیده‌اید.',
  FORBIDDEN: 'اجازه انجام این کار را ندارید.',
  PRODUCT_LIMIT_REACHED: 'به سقف محصولات فعال پلن خود رسیده‌اید.',
  INSUFFICIENT_STOCK: 'موجودی کافی نیست.',
  QUANTITY_LIMIT: 'تعداد از حد مجاز بیشتر است.',
  VARIANT_EXISTS: 'این ترکیب سایز و رنگ قبلاً ثبت شده است.',
  VARIANT_LIMIT_REACHED: 'به حداکثر تعداد سایز/رنگ رسیده‌اید.',
  IMAGE_LIMIT_REACHED: 'حداکثر ۶ تصویر مجاز است.',
  INVALID_IMAGE: 'فایل انتخاب‌شده تصویر معتبر نیست.',
  IMAGE_TOO_SMALL: 'ابعاد تصویر خیلی کوچک است.',
  IMAGE_TOO_LARGE: 'ابعاد تصویر خیلی بزرگ است.',
  INVALID_FILE_TYPE: 'فقط تصاویر JPG، PNG و WEBP مجاز است.',
  PAYLOAD_TOO_LARGE: 'حجم فایل بیشتر از ۵ مگابایت است.',
  INVALID_CATEGORY: 'دسته‌بندی انتخاب‌شده معتبر نیست.',
  USERNAME_TAKEN: 'این شناسه قبلاً استفاده شده است.',
  SHOP_ALREADY_EXISTS: 'شما قبلاً فروشگاه ساخته‌اید.',
  SELLER_NOT_ALLOWED: 'حساب فروشنده شما اجازه ویرایش ندارد.',
  SHOP_REQUIRED: 'ابتدا فروشگاه خود را بسازید.',
  INVALID_COORDINATES: 'عرض و طول جغرافیایی را با هم وارد کنید.',
  INVALID_WORKING_HOURS: 'ساعت کاری معتبر نیست.',
  ALREADY_REPORTED: 'قبلاً گزارش داده‌اید و در حال بررسی است.',
  TARGET_NOT_FOUND: 'مورد گزارش‌شده دیگر در دسترس نیست.',
  CATEGORY_EXISTS: 'دسته‌ای با این نام یا شناسه وجود دارد.',
  CATEGORY_IN_USE: 'این دسته محصول دارد؛ به‌جای حذف، غیرفعالش کنید.',
  COLLECTION_EXISTS: 'مجموعه‌ای با این شناسه وجود دارد.',
  SLUG_REQUIRED: 'برای نام فارسی، شناسه انگلیسی (slug) وارد کنید.',
  INVALID_IMAGE_URL: 'ابتدا تصویر را آپلود کنید.',
  INVALID_STATE_TRANSITION: 'این تغییر وضعیت در حال حاضر ممکن نیست.',
  CANNOT_MODIFY_SELF: 'نمی‌توانید حساب خودتان را تغییر دهید.',
  ADMIN_PROTECTED: 'حساب مدیر را نمی‌توان مسدود کرد.',
  NO_ACTIVE_PERIOD: 'اشتراک تاریخ پایان ندارد؛ کسر زمان ممکن نیست.',
  SUBSCRIPTION_SUSPENDED: 'ابتدا وضعیت تعلیق اشتراک را تغییر دهید.',
  NO_CHANGE: 'تغییری وجود ندارد.',
  REQUIRED_FIELD: 'این فیلد نمی‌تواند خالی باشد.',
  NETWORK: 'ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید.',
};

export const FALLBACK_ERROR = 'مشکلی پیش آمد. لطفاً دوباره تلاش کنید.';

/** A message that is always safe to show to a customer, in Persian. Server text is never shown directly. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return MESSAGES[err.code] ?? FALLBACK_ERROR;
  if (err instanceof TypeError) return MESSAGES.NETWORK;
  return FALLBACK_ERROR;
}
