/** The name a screen reader says for the 3D preview of an imported site (its keys are described separately, by the shared orbit keyboard). */
export const SITE_PREVIEW_CANVAS_LABEL = "Interactive 3D site preview";

/**
 * The file name for the AI visualisation of an imported site. The extension follows the image type the service returned (a data address such as
 * data:image/jpeg;base64,...), so a JPEG is saved as .jpg and a WebP as .webp instead of every file being named .png. An address that is not one of
 * the three image types the render contract allows gets the png name it always had.
 */
export function siteVisualisationFileName(imageDataUrl: string): string {
  const type = /^data:(image\/(?:png|jpeg|webp));base64,/i.exec(imageDataUrl)?.[1]?.toLowerCase();
  return "site-visualisation." + (type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png");
}
