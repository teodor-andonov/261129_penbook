async page => {
  const assets = await page.evaluate(async () => {
    await import("/src/setup.js");
    const { sheet, board, mixed } = await import("/tests/fixtures.js");
    const { formats } = await import("/src/formats.js");
    const demos = [["architectural-sheet", sheet()], ["moodboard", board()], ["mixed-composition", mixed()]];
    return demos.flatMap(([stem, demo]) => ["html", "json"].map(name => ({
      filename: stem + "." + name, text: formats.get(name).encode(demo),
    })));
  });
  for (const asset of assets) {
    const pending = page.waitForEvent("download");
    await page.evaluate(({ filename, text }) => {
      const link = document.createElement("a");
      const url = URL.createObjectURL(new Blob([text]));
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, asset);
    await (await pending).saveAs("public/demos/" + asset.filename);
  }
  return assets.map(asset => [asset.filename, Buffer.byteLength(asset.text)]);
}
