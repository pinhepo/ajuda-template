import { campanha as c } from "@/campanha.config";

/**
 * Textos derivados do arquivo campanha.config.ts. Tudo o que o site diz sobre a campanha
 * (nome, para quem é, cidades) vem daqui, então trocar o arquivo troca o site inteiro.
 * Pode ser importado tanto no servidor quanto no navegador.
 */

const artigo = c.paciente.artigo === "o" ? "o" : "a";
const maiuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

export const PACIENTE = c.paciente.nome.trim();
export const PACIENTE_COMPLETO = [c.paciente.nome, c.paciente.sobrenome].map((t) => t.trim()).filter(Boolean).join(" ");
/** "o Lucas" / "a Maria" */
export const O_PACIENTE = `${artigo} ${PACIENTE}`;
/** "O Lucas" / "A Maria" */
export const O_PACIENTE_MAIUSCULO = maiuscula(O_PACIENTE);
/** "o Lucas Pinheiro" / "a Maria Silva" */
export const O_PACIENTE_COMPLETO = `${artigo} ${PACIENTE_COMPLETO}`;
/** "ao Lucas" / "à Maria" (para frases como "ajudar o Lucas" use O_PACIENTE) */
export const AO_PACIENTE = `${artigo === "o" ? "ao" : "à"} ${PACIENTE}`;

export const NOME_DO_SITE = c.nomeDoSite.trim() || `Operação Ajuda ${O_PACIENTE}`;
/** "plaquetas" / "sangue" */
export const DOACAO = c.doacao.trim() || "sangue";
export const TITULO_DA_HOME = c.tituloDaHome.trim() || `${O_PACIENTE_MAIUSCULO} precisa de ${DOACAO} todos os dias`;
export const PALAVRA_DO_CORACAO = (c.palavraDoCoracao.trim() || "DOE").toUpperCase().slice(0, 6);

export const CARONAS_ATIVAS = Boolean(c.caronas.ativas && c.caronas.cidadeDeSaida.trim());
export const CIDADE_DE_SAIDA = c.caronas.cidadeDeSaida.trim();
export const CIDADE_DO_LOCAL = c.local.cidade.trim();
/** Horário padrão de saída dos carros: "entre 14h e 15h" */
export const SAIDA_PADRAO = c.caronas.saida.trim() || "a combinar";

export const DESCRICAO_DO_SITE = `Doação de ${DOACAO} para ${O_PACIENTE_COMPLETO}${CIDADE_DO_LOCAL ? `, em ${CIDADE_DO_LOCAL}` : ""}. Escolha os dias em que você pode ir${CARONAS_ATIVAS ? " e combine a carona" : ""}.`;

export const EXEMPLO = Boolean(c.exemplo);
