import { createSecurityTxtResponse } from "../../lib/securityTxt";

export const prerender = true;

export function GET() {
  return createSecurityTxtResponse();
}
