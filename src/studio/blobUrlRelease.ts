/**
 * When a blob: URL shown in an <img> may be revoked.
 *
 * The source preview (DocumentPreview.tsx) makes a blob: URL for each rendered page and revoked it in its effect clean-up. React removes the <img> in the same commit
 * whose clean-up then runs, and a removed image keeps loading: when it had not finished, the revoked URL failed under it and Chrome logged
 * "Failed to load resource: net::ERR_FILE_NOT_FOUND" (seen twice in the T-09 re-runs; a diagnostic run timed it: the image took the URL, was removed still
 * loading, the URL was revoked, and the detached image failed about 80 ms later). So a URL is revoked at once only when no image is loading it, and otherwise as
 * soon as each image loading it has loaded or failed. The listeners sit on the image itself, so a removed image still reports. An image that is given another URL
 * (React may keep the element and change its src) stops holding the old one, whose load the browser abandons.
 */
export type LoadingImage = Pick<HTMLImageElement, "complete" | "getAttribute" | "addEventListener" | "removeEventListener">;

export function createBlobUrlRelease(revoke: (url: string) => void = (url) => URL.revokeObjectURL(url)) {
  const loading = new Map<string, Set<LoadingImage>>();
  const released = new Set<string>();
  const holding = new WeakMap<LoadingImage, { url: string; stop: () => void }>();
  const settle = (url: string) => {
    if (!released.has(url) || (loading.get(url)?.size ?? 0) > 0) return;
    released.delete(url);
    loading.delete(url);
    revoke(url);
  };
  return {
    /** `image` is showing `url`: until it has loaded or failed, `url` is not revoked. An image that has already settled, or shows another URL, holds nothing. */
    watch(image: LoadingImage, url: string) {
      const held = holding.get(image);
      if (held && held.url !== url) held.stop();
      if (image.getAttribute("src") !== url || image.complete || holding.get(image)?.url === url) return;
      const images = loading.get(url) ?? new Set<LoadingImage>();
      images.add(image);
      loading.set(url, images);
      const stop = () => {
        image.removeEventListener("load", stop);
        image.removeEventListener("error", stop);
        if (holding.get(image)?.stop === stop) holding.delete(image);
        images.delete(image);
        settle(url);
      };
      holding.set(image, { url, stop });
      image.addEventListener("load", stop);
      image.addEventListener("error", stop);
    },
    /** `url` is no longer wanted: revoked now, or once every image loading it has loaded or failed. */
    release(url: string) {
      released.add(url);
      settle(url);
    },
    /** How many released URLs are still held for an image that is loading them (for tests). */
    held: () => [...released].filter((url) => (loading.get(url)?.size ?? 0) > 0).length,
  };
}
