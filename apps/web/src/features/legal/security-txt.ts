import { PAGINAS, type ConfigLegal } from './comum'

// /.well-known/security.txt (RFC 9116): como avisar de um problema de segurança.
// Vale por um ano a partir do dia do build. A Action de toda segunda gera o site de novo, então a data não vence.
// A hora fica em 00:00 UTC para o arquivo não mudar quando o build roda mais de uma vez no mesmo dia.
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