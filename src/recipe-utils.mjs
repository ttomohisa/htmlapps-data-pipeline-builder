const INPUT_TYPES = new Set(['csv-input', 'jsonl-input', 'parquet-input']);

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function sanitizeGraph(graph) {
  const clean = deepClone(graph);
  if (!clean || typeof clean !== 'object' || !Array.isArray(clean.nodes) || !Array.isArray(clean.edges)) {
    throw new TypeError('Pipeline graph must contain nodes and edges.');
  }
  for (const node of clean.nodes) {
    delete node.runtime;
    delete node.preview;
    delete node.result;
    if (INPUT_TYPES.has(node.type) && node.data && typeof node.data === 'object') {
      for (const key of ['file', 'fileName', 'filename', 'path', 'blobUrl', 'preview', 'result', 'runtime', 'mappings']) delete node.data[key];
    }
  }
  return clean;
}

function stringifyPipeline(graph, { appVersion = '' } = {}) {
  return JSON.stringify({
    format: 'data-pipeline-builder',
    schemaVersion: 1,
    appVersion: String(appVersion || ''),
    graph: sanitizeGraph(graph),
  }, null, 2);
}

function parsePipeline(text) {
  let document;
  try { document = typeof text === 'string' ? JSON.parse(text) : deepClone(text); }
  catch (error) {
    const wrapped = new SyntaxError('Pipeline JSON could not be parsed.');
    wrapped.cause = error;
    throw wrapped;
  }
  const wrapped = document?.format === 'data-pipeline-builder';
  if (wrapped && document.schemaVersion !== 1) throw new TypeError('Unsupported pipeline document version.');
  const graph = wrapped ? document.graph : document;
  return sanitizeGraph(graph);
}

// A partially wired graph is a valid draft. Validate its document shape, not whether it can run.
function prepareForCanvas(graph, core, registry) {
  const candidate = core.cloneGraph(sanitizeGraph(graph));
  if (candidate.coreSchemaVersion !== core.CORE_SCHEMA_VERSION || candidate.app.id !== 'data-pipeline-builder' || candidate.app.schemaVersion !== 1) throw new TypeError('Unsupported pipeline graph version.');
  core.assertValidGraph(candidate);
  for (const node of candidate.nodes) {
    const definition = registry.require(node.type);
    if (node.definitionVersion > definition.definitionVersion || !node.data || typeof node.data !== 'object' || Array.isArray(node.data)) throw new TypeError('Invalid node definition.');
    for (const [key, fallback] of Object.entries(definition.createDefaultData())) {
      const value = node.data[key];
      if (value == null) continue; // Unconfigured fields and the old Select Columns default.
      if (Array.isArray(fallback) || fallback === null && key === 'columns') {
        if (!Array.isArray(value)) throw new TypeError('Expected a list in node settings.');
        const names = key === 'columns' || key === 'groupColumns';
        if (value.some(entry => names ? typeof entry !== 'string' : !entry || typeof entry !== 'object' || Array.isArray(entry))) throw new TypeError('Invalid item in node settings.');
      } else if (typeof value === 'object') throw new TypeError('Invalid scalar node setting.');
    }
  }
  for (const edge of candidate.edges) {
    const from = core.getNode(candidate, edge.source.nodeId), to = core.getNode(candidate, edge.target.nodeId);
    if (!core.getPort(registry, from, edge.source.portId, 'output') || !core.getPort(registry, to, edge.target.portId, 'input')) throw new TypeError('Unknown pipeline connection.');
  }
  return candidate;
}

function inputNodes(graph) {
  return (graph?.nodes || []).filter(node => INPUT_TYPES.has(node.type));
}

// Offer only names known to belong to this input. At schema-changing steps stop
// tracing: downstream names may have been generated or may belong to another input.
function suggestedInputColumns(graph, inputId) {
  const names=new Set(), visited=new Set(), pending=[inputId];
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  while(pending.length) {
    const id=pending.pop();
    if(visited.has(id)) continue;
    visited.add(id);
    for(const edge of graph.edges.filter(e=>e.source.nodeId===id)) {
      const n=nodes.get(edge.target.nodeId); if(!n) continue;
      const d=n.data||{};
      const add=v=>{if(typeof v==='string' && v) names.add(v)};
      if(n.type==='join') {for(const key of d.keys||[]) add(key[edge.target.portId]); continue}
      if(n.type==='union') continue;
      if(n.type==='group-by') {for(const c of d.groupColumns||[]) add(c); for(const a of d.aggregates||[]) if(a.operation!=='count') add(a.column);continue}
      if(n.type==='rename-columns') {for(const rule of d.mappings||[]) add(rule.from);continue}
      if(n.type!=='deduplicate'||d.mode==='selected') for(const c of d.columns||[]) add(c);
      for(const rule of [...(d.keys||[]),...(d.conditions||[]),...(d.casts||[])]) add(rule.column);
      if(n.type==='select-columns' && Array.isArray(d.columns)) continue;
      pending.push(n.id);
    }
  }
  return [...names];
}

function makeRecipe({ id, name, graph, now = Date.now() }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new TypeError('Recipe name is required.');
  return {
    id: String(id || `recipe-${now}`),
    name: cleanName,
    createdAt: Number(now),
    updatedAt: Number(now),
    graph: sanitizeGraph(graph),
  };
}

function normalizeRecipes(value) {
  if (!Array.isArray(value)) return [];
  const normalized = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || !item.id || !item.name || !item.graph) continue;
    try {
      normalized.push({
        id: String(item.id),
        name: String(item.name).trim(),
        createdAt: Number(item.createdAt) || 0,
        updatedAt: Number(item.updatedAt) || Number(item.createdAt) || 0,
        graph: sanitizeGraph(item.graph),
      });
    } catch {}
  }
  return normalized.filter(item => item.name);
}

const RecipeUtils = Object.freeze({ INPUT_TYPES, sanitizeGraph, stringifyPipeline, parsePipeline, prepareForCanvas, inputNodes, suggestedInputColumns, makeRecipe, normalizeRecipes });
globalThis.RecipeUtils = RecipeUtils;
export default RecipeUtils;
