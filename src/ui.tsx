import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { ReactNode, ReactElement, FormEvent } from "react";
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => {
      d.close();
    };
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} aria-label={title}>
      <div className="modal-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon"
          onClick={onClose}
          aria-label="Sluiten"
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <label className="field">
      <span id={labelId}>{label}</span>
      {Children.map(children, (child) => {
        if (
          !isValidElement(child) ||
          !["input", "select", "textarea"].includes(String(child.type))
        )
          return child;
        const control = child as ReactElement<{
          "aria-label"?: string;
          "aria-labelledby"?: string;
          type?: string;
        }>;
        return control.props["aria-label"] || control.props.type === "hidden"
          ? control
          : cloneElement(control, { "aria-labelledby": labelId });
      })}
    </label>
  );
}
export function Form({
  children,
  onSubmit,
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => void | Promise<void>;
}) {
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError("");
        try {
          await onSubmit(new FormData(e.currentTarget));
        } catch {
          setError(
            "Opslaan niet gelukt. Controleer de ingevoerde waarden; pagina’s mogen het totaal niet overschrijden.",
          );
        }
      }}
    >
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  );
}
export const text = (f: FormData, k: string) => String(f.get(k) || "").trim();
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Menu({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        ref.current.open = false;
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details
      className="menu"
      ref={ref}
      onClick={(e) => {
        if ((e.target as Element).closest("button"))
          e.currentTarget.open = false;
      }}
    >
      <summary aria-label="Meer acties">•••</summary>
      <div>{children}</div>
    </details>
  );
}
export function Delete({
  onClick,
  label = "Verwijderen",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      className="danger"
      onClick={() => {
        if (confirm("Weet je zeker dat je dit wilt verwijderen?")) onClick();
      }}
    >
      {label}
    </button>
  );
}
