/* Lossless on-demand reconstruction of redundant generated search postings. */
import { tokens } from './search-core.mjs';

export async function expandSearchIndex(compact, source) {
  if (source.transportVersion === undefined) {
    if (!source.postings || !source.nodePostings || !Array.isArray(source.nodes)) throw new Error('Incomplete full catalogue search index');
    return source;
  }
  if (source.transportVersion !== 1 || source.version !== 1 ||
      !/^[a-f0-9]{64}$/.test(source.rebuildDigest || '') ||
      source.coverage?.works !== compact.works.length || !crypto.subtle) {
    throw new Error('Unsupported compact search transport');
  }
  const postings = Object.create(null), nodePostings = Object.create(null);
  const cache = new Map();
  const get = value => {
    if (!cache.has(value)) cache.set(value, tokens(value));
    return cache.get(value);
  };
  const nodes = source.nodes.map(node => ({...node, works:[]}));
  const byId = new Map(nodes.map(n => [n.id,n]));
  const byUrl = new Map(nodes.filter(n => n.kind==='subsection').map(n => [n.url,n]));
  if (byId.size !== nodes.length) throw new Error('Duplicate search structure identity');
  const placeTokens = compact.places.map(place => {
    const [group,...form] = place[2].split(' › ');
    return [...new Set([...get(group), ...get(form.join(' › ')), ...get(place[3])])];
  });
  const langs = compact.langs.map(get), forms = compact.forms.map(get);
  for (let row=0; row<compact.works.length; row++) {
    const work=compact.works[row], place=compact.places[work[5]];
    const words=new Set([...tokens(work[0]),...placeTokens[work[5]],...langs[work[2]],...forms[work[3]]]);
    for (const word of words) (postings[word] ??= []).push(row);
    let node=byUrl.get(place[0]), depth=0;
    if (!node) throw new Error('Search hierarchy omitted a catalogue section');
    while (node) {
      node.works.push(row);
      if (++depth > 3 || (node.parent && !byId.has(node.parent))) throw new Error('Invalid search hierarchy');
      node=byId.get(node.parent);
    }
  }
  nodes.forEach((node,i) => {
    for (const word of new Set(tokens(node.name))) (nodePostings[word] ??= []).push(i);
  });
  const ordered = o => Object.keys(o).sort().map(k=>[k,o[k]]);
  const evidence=JSON.stringify([ordered(postings),ordered(nodePostings),nodes.map(n=>n.works)]);
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(evidence)))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if (hash!==source.rebuildDigest) throw new Error('Search transport reconstruction integrity mismatch');
  return {...source,nodes,postings,nodePostings};
}
