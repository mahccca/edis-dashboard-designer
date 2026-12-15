import { createContext, useContext, useSyncExternalStore } from "react";
import type { BindingRef } from "../api/types";

export interface SwapComponentRef {
  definitionId: string;
  definitionKey: string;
  version: string;
}

export type ButtonVariantType = "primary" | "secondary" | "outline" | "danger";

export interface SwapActionPayload {
  type: "swapComponent";
  targetNodeId: string; // node ID on current page, or "self"
  swapKind?: "component" | "button";
  component?: SwapComponentRef;
  props?: Record<string, unknown>;
  /** Live API / telemetry data bindings for the swapped component's inputs (e.g. gauge value, kpi value, chart series). */
  bindings?: Record<string, BindingRef>;
  title?: string;
  buttonText?: string;
  buttonVariant?: ButtonVariantType;
  /** Optional nested action (either on the swapped button itself, or as an action button inside a swapped component). */
  nestedAction?: ButtonActionConfig;
  nestedButtonLabel?: string;
  nestedButtonVariant?: ButtonVariantType;
  keepAlive?: boolean;
  showBackButton?: boolean;
}

export interface OpenModalActionPayload {
  type: "openModal";
  component: SwapComponentRef;
  props?: Record<string, unknown>;
  bindings?: Record<string, BindingRef>;
  title?: string;
  nestedAction?: ButtonActionConfig;
  nestedButtonLabel?: string;
  nestedButtonVariant?: ButtonVariantType;
}

export type ButtonActionConfig =
  | { type: "navigate" }
  | SwapActionPayload
  | {
      type: "toggleVisibility";
      targetNodeId: string;
    }
  | OpenModalActionPayload;

export interface ActiveSwapEntry {
  key: string;
  swapKind: "component" | "button";
  component?: SwapComponentRef;
  props?: Record<string, unknown>;
  bindings?: Record<string, BindingRef>;
  title?: string;
  buttonText?: string;
  buttonVariant?: ButtonVariantType;
  nestedAction?: ButtonActionConfig;
  nestedButtonLabel?: string;
  nestedButtonVariant?: ButtonVariantType;
  keepAlive: boolean;
  showBackButton: boolean;
}

export interface SlotNodeState {
  /** Active top-of-stack swapped view (null when showing original content). */
  swapped: ActiveSwapEntry | null;
  /** Stack of nested swaps so clicking Back steps back one level at a time. */
  stack: ActiveSwapEntry[];
  /** Keep-Alive cache of mounted swap views so their local state survives Back/Forward. */
  mountedSwaps: ActiveSwapEntry[];
  hiddenByAction: boolean;
}

export interface SlotModalState {
  component: SwapComponentRef;
  props?: Record<string, unknown>;
  bindings?: Record<string, BindingRef>;
  title?: string;
  nestedAction?: ButtonActionConfig;
  nestedButtonLabel?: string;
  nestedButtonVariant?: ButtonVariantType;
}

const DEFAULT_SLOT_STATE: SlotNodeState = {
  swapped: null,
  stack: [],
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
    payload: Omit<SwapActionPayload, "type" | "targetNodeId">,
  ): void;
  restore(nodeId: string): void;
  toggleVisibility(nodeId: string): void;
  openModal(modal: SlotModalState): void;
  closeModal(): void;
}

function makeSwapKey(payload: Omit<SwapActionPayload, "type" | "targetNodeId">, depth: number): string {
  if (payload.swapKind === "button") {
    return `btn::${depth}::${payload.buttonText ?? "button"}`;
  }
  const c = payload.component;
  return `comp::${c?.definitionId ?? "none"}@${c?.version ?? "0"}::${payload.title ?? ""}::${depth}`;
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
      const swapKind = payload.swapKind === "button" ? "button" : "component";
      const swapKey = makeSwapKey(payload, cur.stack.length + 1);

      const entry: ActiveSwapEntry = {
        key: swapKey,
        swapKind,
        component: payload.component,
        props: payload.props,
        bindings: payload.bindings,
        title: payload.title,
        buttonText: payload.buttonText,
        buttonVariant: payload.buttonVariant,
        nestedAction: payload.nestedAction,
        nestedButtonLabel: payload.nestedButtonLabel,
        nestedButtonVariant: payload.nestedButtonVariant,
        keepAlive,
        showBackButton,
      };

      const nextStack = [...cur.stack, entry];
      const mountedSwaps = keepAlive
        ? cur.mountedSwaps.some((m) => m.key === swapKey)
          ? cur.mountedSwaps.map((m) => (m.key === swapKey ? entry : m))
          : [...cur.mountedSwaps, entry]
        : [entry];

      slots.set(nodeId, {
        ...cur,
        hiddenByAction: false,
        swapped: entry,
        stack: nextStack,
        mountedSwaps,
      });
      emitSlot(nodeId);
    },
    restore(nodeId) {
      const cur = slots.get(nodeId);
      if (!cur || cur.stack.length === 0) return;
      const nextStack = cur.stack.slice(0, -1);
      const nextTop = nextStack.length > 0 ? nextStack[nextStack.length - 1]! : null;
      const keepAlive = cur.swapped?.keepAlive !== false;
      slots.set(nodeId, {
        ...cur,
        swapped: nextTop,
        stack: nextStack,
        mountedSwaps: keepAlive ? cur.mountedSwaps : nextTop ? [nextTop] : [],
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
