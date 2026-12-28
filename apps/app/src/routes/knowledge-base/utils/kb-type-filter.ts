/**
 * The type filter as the API takes it. Images are saved as MEDIA items but
 * shown as files, so filtering on FILE finds them too.
 */
export function kbTypeFilter(types: string[]): string[] {
  return types.includes("FILE") && !types.includes("MEDIA")
    ? [...types, "MEDIA"]
    : types;
}
