import { useId, type ReactNode } from "react";

type FieldProps = { label: string; /** What is wrong, in plain words. The field is marked and the words are read out with it. */ error?: string; children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode };

/** One field of a form, with its name above it and what is wrong below it. */
export function Field({ label, error, children }: FieldProps) {
  const id = useId();
  return (
    <div className="fl">
      <label className="lg2" htmlFor={id}>{label}</label>
      {children({ id, ...(error ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {}) })}
      {error ? <p className="bad" id={`${id}-error`} role="alert">{error}</p> : null}
    </div>
  );
}
/** A line about the whole form, such as "no connection". */
export const FormProblem = ({ children }: { children: ReactNode }) => <p className="bad top" role="alert">{children}</p>;
