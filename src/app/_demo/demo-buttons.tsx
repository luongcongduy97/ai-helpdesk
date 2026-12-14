"use client";

import { useActionState } from "react";
import { demoSignInAction } from "./actions";

export function DemoButtons() {
  const [state, formAction, pending] = useActionState(demoSignInAction, {});
  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex flex-col gap-3 sm:flex-row">
        <button
          type="submit"
          name="role"
          value="customer"
          className="btn-primary"
          disabled={pending}
        >
          Try as customer
        </button>
        <button type="submit" name="role" value="agent" className="btn-primary" disabled={pending}>
          Try as agent
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
    </div>
  );
}
