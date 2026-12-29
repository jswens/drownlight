const SIZES = { token: 256, card: 1000 };

/** Makes a chosen picture small enough to store and send. Tokens keep their transparency; cards become JPEGs. */
export async function shrinkPicture(file: Blob, use: keyof typeof SIZES): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const [w, h] = [image.naturalWidth || 600, image.naturalHeight || 450];
    const scale = Math.min(1, SIZES[use] / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const context = canvas.getContext('2d')!;
    if (use === 'card') {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done, fail) => {
      canvas.toBlob(
        (blob) => (blob ? done(blob) : fail(new Error('empty picture'))),
        use === 'token' ? 'image/png' : 'image/jpeg',
        0.87,
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
