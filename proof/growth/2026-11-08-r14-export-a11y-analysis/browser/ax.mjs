// The browser's accessibility tree, read through the DevTools protocol: what a screen reader is given (role, computed name, description, focusable),
// not the attributes in the markup. No screen reader was run; this is the data one would read.
export const INTERACTIVE = new Set(["button", "link", "textbox", "combobox", "slider", "checkbox", "radio", "tab", "menuitem", "menuitemradio", "menuitemcheckbox", "switch", "spinbutton", "searchbox", "listbox", "option", "application"]);

export async function axNodesIn(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable"); await cdp.send("Accessibility.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    const scope = new Set();
    const walk = (node) => { if (node.backendNodeId) scope.add(node.backendNodeId); for (const child of node.children ?? []) walk(child); if (node.shadowRoots) for (const s of node.shadowRoots) walk(s); };
    for (const nodeId of nodeIds) { const { node } = await cdp.send("DOM.describeNode", { nodeId, depth: -1 }); walk(node); }
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    return { scopeCount: nodeIds.length, nodes: nodes.filter((n) => scope.has(n.backendDOMNodeId)).map((n) => ({
      role: n.role?.value ?? "", name: n.name?.value ?? "", description: n.description?.value ?? "", ignored: !!n.ignored,
      focusable: !!n.properties?.some((p) => p.name === "focusable" && p.value?.value === true), disabled: !!n.properties?.some((p) => p.name === "disabled" && p.value?.value === true),
    })) };
  } finally { await cdp.detach().catch(() => {}); }
}
export const visible = (nodes) => nodes.filter((n) => !n.ignored);
export const unnamedInteractive = (nodes) => visible(nodes).filter((n) => INTERACTIVE.has(n.role) && !n.name.trim());
