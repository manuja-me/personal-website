const HEADING_TAGS = new Set(["h2", "h3", "h4"]);

function extractText(node) {
  if (!node) return "";
  if (node.type === "text" && typeof node.value === "string") {
    return node.value;
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractText).join("");
  }
  return "";
}

function hasAnchorChild(node) {
  if (!node || !Array.isArray(node.children)) return false;
  return node.children.some(
    (child) =>
      (child.type === "element" && child.tagName === "a") ||
      (Array.isArray(child.children) && hasAnchorChild(child))
  );
}

function visitElement(node) {
  if (!node || typeof node !== "object") return;

  if (
    node.type === "element" &&
    HEADING_TAGS.has(node.tagName) &&
    typeof node.properties?.id === "string" &&
    node.properties.id.length > 0 &&
    !hasAnchorChild(node)
  ) {
    const id = node.properties.id;
    const headingText = extractText(node).trim();
    const label = headingText ? `Link to section: ${headingText}` : `Link to section ${id}`;

    if (!Array.isArray(node.children)) {
      node.children = [];
    }

    node.children.push({
      type: "element",
      tagName: "a",
      properties: {
        className: ["heading-anchor"],
        href: `#${id}`,
        ariaLabel: label,
      },
      children: [
        {
          type: "element",
          tagName: "span",
          properties: {
            ariaHidden: "true",
          },
          children: [{ type: "text", value: "#" }],
        },
      ],
    });
    return;
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      visitElement(child);
    }
  }
}

export default function rehypeHeadingLinks() {
  return (tree) => {
    visitElement(tree);
  };
}
