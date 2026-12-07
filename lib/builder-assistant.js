import {blockLabels, newBlock, safeUrl, templates} from './site-builder';

export const assistantBlockTypes = ['hero', 'text', 'features', 'contact', 'heading', 'button', 'faq', 'hours'];

export function applyAssistantChanges(doc, pageId, changes) {
  const page = doc.pages.find(item => item.id === pageId);
  if (!page || !Array.isArray(changes) || changes.length > 8) throw new Error('invalid_changes');
  const blocks = [...page.blocks];
  let next = {...doc};
  for (const change of changes) {
    if (!change || typeof change !== 'object') throw new Error('invalid_change');
    if (change.op === 'template' && templates.some(item => item.id === change.value)) {
      next.template = change.value;
      continue;
    }
    if (change.op === 'color' && typeof change.value === 'string' && /^#[0-9a-f]{6}$/i.test(change.value)) {
      next.color = change.value;
      continue;
    }
    if (change.op === 'add' && assistantBlockTypes.includes(change.type) && blocks.length < 30) {
      const block = newBlock(change.type);
      blocks.push({...block, ...blockFields(change.fields), items: Array.isArray(change.fields?.items)
        ? change.fields.items.filter(item => typeof item === 'string').slice(0, 12).map(item => item.slice(0, 600))
        : block.items});
      continue;
    }
    const index = Number.isInteger(change.index) ? change.index : -1;
    if (index >= 0 && index < blocks.length) {
      if (change.op === 'edit') {
        blocks[index] = {...blocks[index], ...blockFields(change.fields)};
        continue;
      }
      if (change.op === 'move' && Number.isInteger(change.to) && change.to >= 0 && change.to < blocks.length) {
        blocks.splice(change.to, 0, ...blocks.splice(index, 1));
        continue;
      }
    }
    throw new Error('invalid_change');
  }
  return {...next, pages: doc.pages.map(item => item.id === pageId ? {...item, blocks} : item)};
}

function blockFields(fields) {
  const output = {};
  for (const [field, limit] of Object.entries({title:180, text:4000, button:80, url:500})) {
    if (typeof fields?.[field] !== 'string') continue;
    const value = fields[field].trim().slice(0, limit);
    if (field === 'url' && value && !safeUrl(value)) throw new Error('invalid_url');
    output[field] = value;
  }
  return output;
}

export function assistantContext(doc, page) {
  return {
    template: doc.template,
    color: doc.color,
    page: page.title,
    blocks: page.blocks.map(({type, title, text, button}, index) => ({
      index, type, label: blockLabels[type], title, text: text.slice(0, 400), button
    }))
  };
}
