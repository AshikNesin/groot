/**
 * Composed primitives — Base UI-backed building blocks (ports of shadcn
 * components) that are NOT direct re-exports of the Base UI surface. Import via
 *
 *   import { AlertDialog } from "@groot/ui/primitives";
 *
 * so it is explicit that these are composed/styled, not raw Base UI.
 */
export * from "./alert-dialog";
export { ConfirmProvider, useConfirm, type ConfirmOptions } from "./confirm";
