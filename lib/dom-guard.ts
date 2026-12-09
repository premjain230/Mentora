/**
 * DOM Mutation Guard
 *
 * Protects React DOM reconciler from throwing NotFoundError when:
 * 1. Hybrid vanilla JS modules mutate the DOM (e.g., innerHTML updates)
 * 2. Browser extensions (Grammarly, Google Translate, password managers) move or remove nodes
 * 3. Modal and overlay portals are dynamically attached or detached
 *
 * Prevents:
 * "NotFoundError: Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node."
 * "NotFoundError: Failed to execute 'insertBefore' on 'Node': The node before which the new node is to be inserted is not a child of this node."
 */

if (typeof window !== "undefined" && typeof window.Node !== "undefined") {
  const nodeProto = Node.prototype;

  if (!(nodeProto as any).__react_dom_guard__) {
    (nodeProto as any).__react_dom_guard__ = true;

    const originalRemoveChild = nodeProto.removeChild;
    nodeProto.removeChild = function <T extends Node>(child: T): T {
      if (child && child.parentNode !== this) {
        return child;
      }
      return originalRemoveChild.call(this, child) as T;
    };

    const originalInsertBefore = nodeProto.insertBefore;
    nodeProto.insertBefore = function <T extends Node>(
      newNode: T,
      referenceNode: Node | null
    ): T {
      if (referenceNode && referenceNode.parentNode !== this) {
        return this.appendChild(newNode) as T;
      }
      return originalInsertBefore.call(this, newNode, referenceNode) as T;
    };

    const originalReplaceChild = nodeProto.replaceChild;
    nodeProto.replaceChild = function <T extends Node>(
      newChild: Node,
      oldChild: T
    ): T {
      if (oldChild && oldChild.parentNode !== this) {
        return oldChild;
      }
      return originalReplaceChild.call(this, newChild, oldChild) as T;
    };
  }
}

export {};
