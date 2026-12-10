import type { ComponentChildren } from "preact";
import { Button } from "@/design-system/Button";
import { Modal } from "@/design-system/Modal";

export interface ConfirmDialogProps {
  open: boolean;
  /** Pregunta directa: "¿Eliminar el proyecto Atlas?" */
  title: ComponentChildren;
  /** Qué se pierde de forma irreversible. Obligatorio. */
  consequence: ComponentChildren;
  /** Repite la acción: "Eliminar proyecto", nunca "Aceptar". */
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Muestra el botón de confirmación cargando mientras se ejecuta la acción. */
  loading?: boolean;
  children?: ComponentChildren;
}

/** Confirmación de acción destructiva. El foco inicial va a "Cancelar". */
export function ConfirmDialog({
  open,
  title,
  consequence,
  confirmLabel,
  cancelLabel = "Cancelar",
  onConfirm,
  onCancel,
  loading = false,
  children,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onCancel();
      }}
      title={title}
      description={consequence}
      role="alertdialog"
      size="sm"
      hideCloseButton
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={loading} data-autofocus="">
            {cancelLabel}
          </Button>
          <Button variant="primary" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
