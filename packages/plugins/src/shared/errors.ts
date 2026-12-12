export class LocalizedError extends Error {
  readonly zh: string;

  constructor(message: string, zh: string) {
    super(message);
    this.zh = zh;
  }
}

export function errorText(error: unknown, zh: boolean) {
  if (error instanceof LocalizedError && zh) return error.zh;
  if (error instanceof Error) return error.message;
  return zh ? '操作失败。' : 'Operation failed.';
}
