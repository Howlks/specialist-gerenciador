import { PAGINAS, type ConfigLegal } from './comum'

// /.well-known/security.txt (RFC 9116): how to report a security problem.
// Valid for one year from the build day. The Action every Monday builds the site again, so the date does not expire.
// The time stays at 00:00 UTC so the file does not change when the build runs more than once on the same day.
export function montarSecurityTxt({ cfg, agora = new Date() }: { cfg: Pick<ConfigLegal, "marca" | "responsavel">; agora?: Date }): string {
  const url = String(cfg.marca?.url || "").replace(/\/$/, "");
  const email = String(cfg.responsavel?.email || "").trim();
  const politica = url ? `${url}/${PAGINAS.seguranca.pt}` : "";
  if (!email && !politica) return "";
  const expira = new Date(Date.UTC(agora.getUTCFullYear() + 1, agora.getUTCMonth(), agora.getUTCDate()));
  return (
    [
      `Contact: ${email ? "mailto:" + email : politica}`,
      `Expires: ${expira.toISOString()}`,
      "Preferred-Languages: pt, en",
      url ? `Canonical: ${url}/.well-known/security.txt` : "",
      politica ? `Policy: ${politica}` : "",
    ]
      .filter(Boolean)
      .join("\n") + "\n"
  );
}