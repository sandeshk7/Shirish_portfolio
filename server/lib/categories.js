'use strict';

function parentIdOf(category) {
  const value = category.parent_id;
  if (value === null || value === undefined || value === '') return null;
  return Number(value);
}

function buildTree(categories, { publishedOnly = false } = {}) {
  const all = categories.map((category) => ({ ...category }));
  const byId = new Map(all.map((category) => [Number(category.id), category]));

  function isVisible(node) {
    if (!publishedOnly) return true;
    let current = node;
    const seen = new Set();
    while (current) {
      if (current.is_published === false || current.is_published === 'false') {
        return false;
      }
      const id = Number(current.id);
      if (seen.has(id)) break;
      seen.add(id);
      const parentId = parentIdOf(current);
      if (parentId === null) break;
      current = byId.get(parentId);
    }
    return true;
  }

  const nodes = new Map();
  for (const category of all) {
    if (!isVisible(category)) continue;
    nodes.set(Number(category.id), { ...category, children: [] });
  }

  const roots = [];
  for (const node of nodes.values()) {
    const parentId = parentIdOf(node);
    if (parentId !== null && nodes.has(parentId)) {
      nodes.get(parentId).children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sort = (list) => {
    list.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        Number(a.id) - Number(b.id)
    );
    list.forEach((node) => sort(node.children));
  };
  sort(roots);
  return roots;
}

function descendantIds(categories, id) {
  const target = Number(id);
  const result = [];
  const queue = [target];

  while (queue.length) {
    const current = queue.shift();
    for (const category of categories) {
      const categoryId = Number(category.id);
      if (
        Number(category.parent_id) === current &&
        !result.includes(categoryId)
      ) {
        result.push(categoryId);
        queue.push(categoryId);
      }
    }
  }

  return result;
}

module.exports = { buildTree, descendantIds, parentIdOf };
