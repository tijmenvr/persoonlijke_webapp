// Alle bestanden worden lokaal in de browser verwerkt; er wordt niets geüpload.
export async function shrinkImage(
  source: Blob | HTMLCanvasElement,
  max = 480,
  quality = 0.72,
) {
  let canvas: HTMLCanvasElement;
  if (source instanceof HTMLCanvasElement) canvas = source;
  else {
    const bitmap = await createImageBitmap(source);
    canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  }
  const scale = Math.min(1, max / Math.max(canvas.width, canvas.height));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  out.getContext("2d")!.drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", quality);
}
export async function pdfjs() {
  const lib = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url"))
    .default;
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib;
}
export type PdfItem = { s: string; x: number; w: number };
export async function pdfLines(data: ArrayBuffer): Promise<PdfItem[][]> {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data }).promise;
  const out: PdfItem[][] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 40); p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const items = (
      content.items as { str: string; transform: number[]; width: number }[]
    )
      .filter((i) => i.str?.trim())
      .map((i) => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width }))
      .sort((a, b) => b.y - a.y);
    // Fragmenten met (bijna) dezelfde hoogte vormen samen één regel.
    const lines: { y: number; items: PdfItem[] }[] = [];
    for (const it of items) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
      else lines.push({ y: it.y, items: [it] });
    }
    for (const l of lines) out.push(l.items.sort((a, b) => a.x - b.x));
  }
  return out;
}
export type BookMeta = {
  title: string;
  author: string;
  pages: number | null;
  cover?: string;
};
export async function readBook(file: File): Promise<BookMeta> {
  const name = file.name.replace(/\.(epub|pdf)$/i, "").replace(/[_-]+/g, " ");
  const data = await file.arrayBuffer();
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data })
      .promise;
    const info = ((await doc.getMetadata()).info || {}) as {
      Title?: string;
      Author?: string;
    };
    let cover: string | undefined;
    try {
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const scale = 320 / viewport.width;
      const v = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = v.width;
      canvas.height = v.height;
      await page.render({ canvas, viewport: v }).promise;
      cover = await shrinkImage(canvas, 320, 0.7);
    } catch {}
    return {
      title: info.Title?.trim() || name,
      author: info.Author?.trim() || "",
      pages: doc.numPages || null,
      cover,
    };
  }
  const { unzipSync, strFromU8 } = await import("fflate");
  const zip = unzipSync(new Uint8Array(data));
  const xml = (path: string) =>
    new DOMParser().parseFromString(
      strFromU8(zip[path] || new Uint8Array()),
      "application/xml",
    );
  const opfPath =
    xml("META-INF/container.xml")
      .querySelector("rootfile")
      ?.getAttribute("full-path") || "";
  const opf = xml(opfPath);
  const dir = opfPath.includes("/") ? opfPath.replace(/[^/]+$/, "") : "";
  const tag = (t: string) =>
    opf.getElementsByTagNameNS("*", t)[0]?.textContent?.trim() || "";
  const items = [...opf.querySelectorAll("manifest > item")];
  const coverId = opf
    .querySelector('meta[name="cover"]')
    ?.getAttribute("content");
  const coverItem =
    items.find((i) => i.getAttribute("properties")?.includes("cover-image")) ||
    items.find((i) => i.getAttribute("id") === coverId);
  let cover: string | undefined;
  const coverFile = coverItem && zip[dir + coverItem.getAttribute("href")];
  if (coverFile)
    try {
      cover = await shrinkImage(
        new Blob([coverFile as BlobPart], {
          type: coverItem!.getAttribute("media-type") || "image/jpeg",
        }),
        320,
        0.7,
      );
    } catch {}
  // Schatting: ±1800 tekens per gedrukte pagina.
  let chars = 0;
  for (const ref of opf.querySelectorAll("spine > itemref")) {
    const item = items.find(
      (i) => i.getAttribute("id") === ref.getAttribute("idref"),
    );
    const f = item && zip[dir + item.getAttribute("href")];
    if (f) chars += strFromU8(f).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").length;
  }
  return {
    title: tag("title") || name,
    author: tag("creator"),
    pages: chars ? Math.max(1, Math.round(chars / 1800)) : null,
    cover,
  };
}
