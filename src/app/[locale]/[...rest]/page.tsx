import { notFound } from "next/navigation";

/** Unknown paths under /en or /bn show the translated not-found page. */
export default function CatchAll(): never {
  notFound();
}
