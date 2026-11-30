/** Resize and re-encode pixels, excluding original EXIF/GPS from AI requests. */
export async function prepareAIImage(file: File, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width < 32 || bitmap.height < 32 || bitmap.width * bitmap.height > 20_000_000)
      throw new Error("Choose an image at least 32 pixels wide and tall, up to 20 megapixels.");
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image preparation is unavailable in this browser.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    signal?.throwIfAborted();
    return {type: "inlineData" as const, inlineData: {mimeType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.85).split(",")[1]}};
  } finally { bitmap.close(); }
}
