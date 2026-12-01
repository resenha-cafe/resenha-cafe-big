const KINDS = new Set(["indirect", "direct_short", "direct_long", "apud"]);
const LABELS = new Set(["page", "chapter", "section", "volume", "figure", "table"]);

const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * Contrato do nó Tiptap: { type: "citation", attrs: {
 *   nodeId, workId, kind, locator, locatorLabel, apudWorkId, excerptId } }
 */
export function extractCitations(doc) {
  const citations = [];
  const errors = [];
  const seen = new Set();

  const visit = (node) => {
    if (!node || typeof node !== "object") return;

    if (node.type === "citation") {
      const a = node.attrs ?? {};
      const nodeId = str(a.nodeId);
      const workId = str(a.workId);
      const kind = a.kind ?? "indirect";
      const locatorLabel = a.locatorLabel ?? "page";
      const locator = str(a.locator);
      const apudWorkId = str(a.apudWorkId);
      const excerptId = str(a.excerptId);
      const at = nodeId ?? "(sem nodeId)";

      if (!nodeId) errors.push("citação sem nodeId");
      else if (seen.has(nodeId)) errors.push(`nodeId duplicado: ${nodeId}`);
      else seen.add(nodeId);

      if (!workId) errors.push(`citação ${at}: workId ausente`);
      if (!KINDS.has(kind)) errors.push(`citação ${at}: kind inválido`);
      if (!LABELS.has(locatorLabel)) errors.push(`citação ${at}: locatorLabel inválido`);
      if ((kind === "apud") !== (apudWorkId !== null)) {
        errors.push(`citação ${at}: apud exige a obra original (apudWorkId), e só apud a usa`);
      }
      if ((kind === "direct_short" || kind === "direct_long") && !locator) {
        errors.push(`citação ${at}: citação direta exige página (NBR 10520)`);
      }

      citations.push({
        id: crypto.randomUUID(),
        nodeId, workId, kind, locator, locatorLabel, apudWorkId, excerptId,
      });
    }

    if (Array.isArray(node.content)) node.content.forEach(visit);
  };

  visit(doc);
  return { citations, errors };
}