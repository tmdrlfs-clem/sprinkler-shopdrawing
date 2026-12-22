
/* ══════════════════════════════════════════════════════════════
   Marks carried inside a saved PDF
   The marks are drawn onto the page as plain linework, which cannot be
   edited again. So the PDF also carries what was drawn and the drawing as
   it was before, under two private keys in its catalog. Opening it can then
   go back to a clean drawing with live marks, instead of putting new marks
   over a picture of the old ones.
   ══════════════════════════════════════════════════════════════ */

const EMBED = {info:"SprinklerDrafterMarks", marks:"SprinklerDrafterMarks", base:"SprinklerDrafterBase"};

function embedMarks(out, baseBytes, payload){
  const {PDFName, PDFString} = PDFLib;
  const put = (key, bytes) => out.catalog.set(PDFName.of(key), out.context.register(out.context.stream(bytes)));
  put(EMBED.marks, new TextEncoder().encode(JSON.stringify(payload)));
  put(EMBED.base, new Uint8Array(baseBytes));
  /* The info entry is what pdf.js can see cheaply on opening. It repeats the
     modification date, so a later edit in another program shows. */
  const now = new Date();
  out.setModificationDate(now);
  out.context.lookup(out.context.trailerInfo.Info).set(PDFName.of(EMBED.info), PDFString.fromDate(now));
}

/* From pdf.js metadata: null when there are no marks to load. */
function embedStatus(info){
  const stamp = info && info.Custom && info.Custom[EMBED.info];
  return stamp ? {editedSince: info.ModDate !== stamp} : null;
}

async function readMarks(bytes){
  const {PDFDocument, PDFName} = PDFLib;
  const pdf = await PDFDocument.load(bytes, {updateMetadata:false});
  const get = key => { const s = pdf.catalog.lookup(PDFName.of(key)); return s && PDFLib.decodePDFRawStream(s).decode(); };
  const marks = get(EMBED.marks), base = get(EMBED.base);
  if(!marks || !base) return null;
  const payload = JSON.parse(new TextDecoder().decode(marks));
  if(!payload.doc || !payload.doc.pages) return null;
  return {doc:payload.doc, fileName:payload.fileName, base:base.slice().buffer};
}

function marksSummary(doc){
  const n = {head:0, pipe:0, measurement:0, obstruction:0, room:0};
  for(const pg of Object.values(doc.pages||{})){
    n.head += (pg.heads||[]).length; n.pipe += (pg.pipes||[]).length; n.measurement += (pg.measures||[]).length;
    n.obstruction += (pg.obstacles||[]).length; n.room += (pg.rooms||[]).length;
  }
  return Object.entries(n).filter(([,v])=>v).map(([k,v])=>`${v} ${k}${v>1?"s":""}`).join(", ");
}
