"use client";

import { type RefObject, useEffect } from "react";

/**
 * After a form submission comes back with errors, move keyboard focus to the
 * first invalid field, so keyboard and screen reader users land on the problem.
 */
export function useFocusFirstInvalid(formRef: RefObject<HTMLFormElement | null>, state: unknown) {
  useEffect(() => {
    const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    field?.focus();
  }, [formRef, state]);
}
