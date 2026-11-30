import { Fragment, Slice, type MarkType, type Node } from "@tiptap/pm/model";

// Removes every link mark from a pasted slice, keeping the text and all other
// marks. Used as ProseMirror's `transformPasted` in editors where links must
// only ever come from the explicit Link button — otherwise an email address
// copied from Gmail/Outlook (pasted as `<a href="mailto:…">`) arrives as a
// link the user never asked for.
export function stripLinkMarks(slice: Slice, linkType: MarkType): Slice {
  function mapFragment(fragment: Fragment): Fragment {
    const nodes: Node[] = [];
    fragment.forEach((node) => {
      if (node.isText) nodes.push(node.mark(linkType.removeFromSet(node.marks)));
      else nodes.push(node.copy(mapFragment(node.content)));
    });
    return Fragment.fromArray(nodes);
  }
  return new Slice(mapFragment(slice.content), slice.openStart, slice.openEnd);
}
