export const MAX_FILES = 10;
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;

export function checkFiles(list: FileList | File[], current: number) {
  const accepted: File[] = [];
  const problems: string[] = [];
  for (const file of Array.from(list)) {
    const image = file.type.startsWith('image/');
    const video = file.type.startsWith('video/');
    if (!image && !video) problems.push(`${file.name}: formato no permitido`);
    else if (image && file.size > MAX_IMAGE) problems.push(`${file.name}: la imagen supera 4 MB`);
    else if (video && file.size > MAX_VIDEO) problems.push(`${file.name}: el video supera 50 MB`);
    else if (current + accepted.length >= MAX_FILES) { problems.push(`Máximo ${MAX_FILES} archivos`); break; }
    else accepted.push(file);
  }
  return { accepted, problems };
}