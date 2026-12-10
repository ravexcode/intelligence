/**
 * Design system V3.2 — punto de entrada.
 * Importar este módulo carga tokens, base y estilos de componentes.
 */
import "@/design-system/fonts.css";
import "@/design-system/tokens.css";
import "@/design-system/base.css";
import "@/design-system/components.css";

export { cx } from "@/design-system/cx";
export { Button } from "@/design-system/Button";
export type { ButtonProps, ButtonSize, ButtonVariant } from "@/design-system/Button";
export { Card, Divider, GlassPanel, Panel } from "@/design-system/Surfaces";
export type { DividerProps } from "@/design-system/Surfaces";
export { Checkbox, Field, Input, SearchInput, Select, Switch, Textarea } from "@/design-system/Field";
export type {
  CheckboxProps,
  FieldControlProps,
  FieldProps,
  InputProps,
  InputType,
  SearchInputProps,
  SelectOption,
  SelectProps,
  SwitchProps,
  TextareaProps,
} from "@/design-system/Field";
export { Table } from "@/design-system/Table";
export type { SortDirection, TableColumn, TableProps, TableSort } from "@/design-system/Table";
export { StatusBadge, resolveStatus } from "@/design-system/StatusBadge";
export type { IssueStatus, ReviewDecision, RunStatus, StatusBadgeProps, StatusTone } from "@/design-system/StatusBadge";
export { Chip } from "@/design-system/Chip";
export type { ChipProps, ChipVariant } from "@/design-system/Chip";
export { OriginChip, originLabel } from "@/design-system/OriginChip";
export type { Origin, OriginChipProps } from "@/design-system/OriginChip";
export { Modal } from "@/design-system/Modal";
export type { ModalProps } from "@/design-system/Modal";
export { ConfirmDialog } from "@/design-system/ConfirmDialog";
export type { ConfirmDialogProps } from "@/design-system/ConfirmDialog";
export { Menu } from "@/design-system/Menu";
export type { MenuItem, MenuProps } from "@/design-system/Menu";
export { ToastProvider, clearToasts, dismissToast, showToast, toasts, useToast } from "@/design-system/Toast";
export type { ToastItem, ToastKind, ToastOptions } from "@/design-system/Toast";
export { Skeleton } from "@/design-system/Skeleton";
export type { SkeletonProps, SkeletonShape } from "@/design-system/Skeleton";
export { EmptyState } from "@/design-system/EmptyState";
export type { EmptyStateProps } from "@/design-system/EmptyState";
export { ErrorBlock } from "@/design-system/ErrorBlock";
export type { ErrorBlockProps } from "@/design-system/ErrorBlock";
export { Logo, LOGO_MIN_SIZE } from "@/assets/logo/Logo";
export type { LogoMode, LogoProps } from "@/assets/logo/Logo";
