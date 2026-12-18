import { campanha as c } from "@/campanha.config";

/**
 * Textos derivados do arquivo campanha.config.ts. Tudo o que o site diz sobre a campanha
 * (nome, para quem é, cidades, endereço) vem daqui, então trocar o arquivo troca o site inteiro.
 * Pode ser importado tanto no servidor quanto no navegador.
 */

const artigo = c.paciente.artigo === "o" ? "o" : "a";
const maiuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

export const PACIENTE = c.paciente.nome.trim();
export const PACIENTE_COMPLETO = [c.paciente.nome, c.paciente.sobrenome].map((t) => t.trim()).filter(Boolean).join(" ");
/** Nome completo: é o que o doador diz na recepção do hemocentro. */
export const NOME_PACIENTE = PACIENTE_COMPLETO;
/** "o Pedro" / "a Maria" */
export const O_PACIENTE = `${artigo} ${PACIENTE}`;
/** "O Pedro" / "A Maria" */
export const O_PACIENTE_MAIUSCULO = maiuscula(O_PACIENTE);
/** "o Pedro Alves" / "a Maria Silva" */
export const O_PACIENTE_COMPLETO = `${artigo} ${PACIENTE_COMPLETO}`;
/** "do Pedro" / "da Maria" */
export const DO_PACIENTE = `d${artigo} ${PACIENTE}`;
/** "pelo Pedro" / "pela Maria" */
export const PELO_PACIENTE = `pel${artigo} ${PACIENTE}`;
/** "ao Pedro" / "à Maria" */
export const AO_PACIENTE = `${artigo === "o" ? "ao" : "à"} ${PACIENTE}`;

/** Nome curto do site, usado no topo, nas abas e nas imagens: "Ajude a Maria". */
export const MARCA = c.nomeDoSite.trim() || `Ajude ${O_PACIENTE}`;
export const NOME_DO_SITE = MARCA;
/** "plaquetas" / "sangue" */
export const DOACAO = c.doacao.trim() || "sangue";
export const TITULO_DA_HOME = c.tituloDaHome.trim() || `${O_PACIENTE_MAIUSCULO} precisa de ${DOACAO} todos os dias`;

export const LOCAL_NOME = c.local.nome.trim();
export const CIDADE_DO_LOCAL = c.local.cidade.trim() || "a cidade do hemocentro";
export const CARONAS_ATIVAS = Boolean(c.caronas.ativas && c.caronas.cidadeDeSaida.trim());
export const CIDADE_DE_SAIDA = c.caronas.cidadeDeSaida.trim() || "a cidade de saída";

/** Horário sugerido de saída dos carros, como "14h30". */
export const SAIDA_PADRAO = c.caronas.saida.trim() || "14h30";
/**
 * Ponto de encontro padrão das caronas, em duas partes: o que vem antes dos dois-pontos é o nome curto
 * (usado nas frases, ex.: "da Praça Central"); o resto é o endereço.
 */
export const PONTO_PADRAO = c.caronas.pontoDeEncontro.trim() || "Praça Central";

/** Endereço público do site (sem barra no fim). Vem do config ou da variável NEXT_PUBLIC_SITE_URL. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || c.siteUrl || "http://localhost:3000").trim().replace(/\/+$/, "");
/** O mesmo endereço, sem "https://", como aparece escrito nas imagens. */
export const SITE_CURTO = SITE_URL.replace(/^https?:\/\//, "");

export const DESCRICAO_DO_SITE = `Doação de ${DOACAO} para ${O_PACIENTE_COMPLETO}, em ${CIDADE_DO_LOCAL}. Escolha os dias em que você pode ir${CARONAS_ATIVAS ? " e combine a carona" : ""}.`;

export const EXEMPLO = Boolean(c.exemplo);
