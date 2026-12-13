import { createContext, useContext, useSyncExternalStore } from "react";

export interface SwapComponentRef {
  definitionId: string;
  definitionKey: string;
  version: string;
}

export type ButtonActionConfig =
  | { type: "navigate" }
  | {
      type: "swapComponent";
      targetNodeId: string; // node ID on current page, or "self"
      component: SwapComponentRef;
      title?: string;
      keepAlive?: boolean;
      showBackButton?: boolean;
    }
  | {
      type: "toggleVisibility";
      targetNodeId: string;
    }
  | {
      type: "openModal";
      component: SwapComponentRef;
      title?: string;
    };

export interface SlotNodeState {
  swapped: {
    component: SwapComponentRef;
    title?: string;
    keepAlive: boolean;
    showBackButton: boolean;
  } | null;
  /** Keep-Alive cache of previously swapped components so their state survives toggling back and forth. */
  mountedSwaps: Array<{
    key: string;
    component: SwapComponentRef;
    title?: string;
  }>;
  hiddenByAction: boolean;
}

export interface SlotModalState {
  component: SwapComponentRef;
  title?: string;
}

const DEFAULT_SLOT_STATE: SlotNodeState = {
  swapped: null,
  mountedSwaps: [],
  hiddenByAction: false,
};

type Listener = () => void;

export interface SlotStore {
  getSlot(nodeId: string): SlotNodeState;
  subscribeSlot(nodeId: string, listener: Listener): () => void;
  getModal(): SlotModalState | null;
  subscribeModal(listener: Listener): () => void;
  swap(
    nodeId: string,
    payload: {
      component: SwapComponentRef;
      title?: string;
      keepAlive?: boolean;
      showBackButton?: boolean;
    },
  ): void;
  restore(nodeId: string): void;
  toggleVisibility(nodeId: string): void;
  openModal(modal: SlotModalState): void;
  closeModal(): void;
}

export function createSlotStore(): SlotStore {
  const slots = new Map<string, SlotNodeState>();
  const slotListeners = new Map<string, Set<Listener>>();
  let modal: SlotModalState | null = null;
  const modalListeners = new Set<Listener>();

  const emitSlot = (nodeId: string) => {
    const set = slotListeners.get(nodeId);
    if (!set) return;
    for (const fn of set) fn();
  };

  const emitModal = () => {
    for (const fn of modalListeners) fn();
  };

  return {
    getSlot(nodeId: string): SlotNodeState {
      return slots.get(nodeId) ?? DEFAULT_SLOT_STATE;
    },
    subscribeSlot(nodeId: string, listener: Listener): () => void {
      let set = slotListeners.get(nodeId);
      if (!set) {
        set = new Set();
        slotListeners.set(nodeId, set);
      }
      set.add(listener);
      return () => {
        set?.delete(listener);
        if (set && set.size === 0) slotListeners.delete(nodeId);
      };
    },
    getModal(): SlotModalState | null {
      return modal;
    },
    subscribeModal(listener: Listener): () => void {
      modalListeners.add(listener);
      return () => modalListeners.delete(listener);
    },
    swap(nodeId, payload) {
      const cur = slots.get(nodeId) ?? DEFAULT_SLOT_STATE;
      const keepAlive = payload.keepAlive !== false;
      const showBackButton = payload.showBackButton !== false;
      const swapKey = `${payload.component.definitionId}@${payload.component.version}`;
      const mountedSwaps = keepAlive
        ? cur.mountedSwaps.some((m) => m.key === swapKey)
          ? cur.mountedSwaps
          : [...cur.mountedSwaps, { key: swapKey, component: payload.component, title: payload.title }]
        : [{ key: swapKey, component: payload.component, title: payload.title }];

      slots.set(nodeId, {
        ...cur,
        hiddenByAction: false,
        swapped: {
          component: payload.component,
          title: payload.title,
          keepAlive,
          showBackButton,
        },
        mountedSwaps,
      });
      emitSlot(nodeId);
    },
    restore(nodeId) {
      const cur = slots.get(nodeId);
      if (!cur || !cur.swapped) return;
      slots.set(nodeId, {
        ...cur,
        swapped: null,
        mountedSwaps: cur.swapped.keepAlive ? cur.mountedSwaps : [],
      });
      emitSlot(nodeId);
    },
    toggleVisibility(nodeId) {
      const cur = slots.get(nodeId) ?? DEFAULT_SLOT_STATE;
      slots.set(nodeId, {
        ...cur,
        hiddenByAction: !cur.hiddenByAction,
      });
      emitSlot(nodeId);
    },
    openModal(nextModal) {
      modal = nextModal;
      emitModal();
    },
    closeModal() {
      if (modal === null) return;
      modal = null;
      emitModal();
    },
  };
}

export const SlotStoreContext = createContext<SlotStore | null>(null);

export function useSlotStore(): SlotStore | null {
  return useContext(SlotStoreContext);
}

export function useSlotState(nodeId: string): SlotNodeState {
  const store = useContext(SlotStoreContext);
  return useSyncExternalStore(
    (cb) => (store ? store.subscribeSlot(nodeId, cb) : () => {}),
    () => (store ? store.getSlot(nodeId) : DEFAULT_SLOT_STATE),
    () => DEFAULT_SLOT_STATE,
  );
}

export function useSlotModal(): SlotModalState | null {
  const store = useContext(SlotStoreContext);
  return useSyncExternalStore(
    (cb) => (store ? store.subscribeModal(cb) : () => {}),
    () => (store ? store.getModal() : null),
    () => null,
  );
}
