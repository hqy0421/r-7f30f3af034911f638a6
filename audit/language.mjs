// 语种继承与跨节迁入审计。
// 段落（para）与引语（quote）可声明 language；未声明时承接最近的上层声明，
// folio（整稿根）是最外层声明，缺省值由契约给出。内层显式声明会截断继承，
// 离开该内层后回到父层，由并列节点各自重新计算。
//
// 每个节点都解析出：
//   language  有效语种（含继承所得）
//   owner     实际承载该语种、可直接修改的最近声明节点
//   explicit  本节点是否自行声明了 language
// 同一声明影响多个继承节点时只领一件退件，因此按 owner 归组，每组至多一条。

function languageRule(contract) {
  return contract.rules.section.attributes.language;
}

// 各版别共用的语言取值全集（见 vocabulary 的 language 枚举）。
// 区分两种情形：取值不在全集内 -> 非法值，由 value 退件负责；
// 在全集内但不在当前版别域内 -> 本版不可用，由 language-unavailable 退件负责。
export const KNOWN_LANGUAGES = Object.freeze(["zh", "en", "fr"]);

export function rootLanguage(contract, root) {
  const spec = languageRule(contract);
  return Object.hasOwn(root.attrs, "language") ? root.attrs.language : spec.fallback;
}

export function resolveLanguages(index, contract) {
  const records = new Map();
  const walk = (node, inherited) => {
    const explicit = Object.hasOwn(node.attrs, "language");
    const language = explicit ? node.attrs.language : inherited.language;
    const owner = explicit ? node.id : inherited.owner;
    records.set(node.id, {language, owner, explicit});
    for (const child of node.children) {
      walk(child, {language, owner});
    }
  };
  const root = index.row(index.rootId).node;
  walk(root, {language: rootLanguage(contract, root), owner: root.id});
  return records;
}

// 归组每个声明节点实际支配的稿位，并指出在当前版别不可用的声明。
export function languageGroups(index, contract) {
  const records = resolveLanguages(index, contract);
  const domain = contract.languageDomain();
  const groups = new Map();
  for (const [id, record] of records) {
    if (!groups.has(record.owner)) {
      groups.set(record.owner, {
        owner: record.owner,
        language: record.language,
        // 取值是已知语种却不在本版语种域内，即本版不可用。
        // 无法识别的字符串由 value 退件负责，这里不另立语种退件。
        unavailable: KNOWN_LANGUAGES.includes(record.language) &&
          !domain.includes(record.language),
        affected: []
      });
    }
    groups.get(record.owner).affected.push(id);
  }
  return groups;
}
