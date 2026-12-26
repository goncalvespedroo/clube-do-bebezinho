export interface Marketplace {
  name: string;
  logo: string;
  width: number;
  height: number;
}

export interface Benefit {
  icon: "baby" | "bell";
  title: string;
  text: string;
}

export interface SiteConfig {
  /** Final domain, without a trailing slash. Used by og:url and og:image. */
  url: string;
  name: string;
  title: string;
  description: string;
  logoAlt: string;
  badge: string;
  headline: { before: string; highlight: string; after: string };
  button: string;
  /** Real number informed by the client. null hides the block. */
  memberCount: number | null;
  marketplaces: Marketplace[];
  benefits: Benefit[];
  note: string;
  /** Meta Pixel ID, digits only. null loads no pixel script. */
  metaPixelId: string | null;
}

export const site: SiteConfig = {
  url: "https://clubedobebezinho.com.br",
  name: "Clube do Bebezinho",
  title: "Clube do Bebezinho",
  description:
    "Economize até 70% nas compras do seu bebê. Promoções e cupons no WhatsApp, em um grupo gratuito.",
  logoAlt: "Clube do Bebezinho, ofertas de mãe para mãe",
  badge: "PROMOÇÕES E CUPONS EXCLUSIVOS",
  headline: { before: "ECONOMIZE ATÉ", highlight: "70%", after: "NAS COMPRAS DO SEU BEBÊ" },
  button: "QUERO ENTRAR NO GRUPO",
  memberCount: null,
  marketplaces: [
    { name: "Shopee", logo: "/images/marketplaces/shopee.svg", width: 84, height: 27 },
    {
      name: "Mercado Livre",
      logo: "/images/marketplaces/mercado-livre.webp",
      width: 49,
      height: 40,
    },
    { name: "Amazon", logo: "/images/marketplaces/amazon.webp", width: 66, height: 22 },
    { name: "Magalu", logo: "/images/marketplaces/magalu.webp", width: 80, height: 24 },
    { name: "TikTok Shop", logo: "/images/marketplaces/tiktok-shop.svg", width: 111, height: 20 },
  ],
  benefits: [
    {
      icon: "baby",
      title: "Tudo do Bebê com Desconto",
      text: "Enxoval, fraldas, berço, carrinho e mais.",
    },
    {
      icon: "bell",
      title: "Avisos em tempo real",
      text: "Promoções relâmpago e cupons de desconto direto no seu WhatsApp",
    },
  ],
  note: "Grupo 100% gratuito • Apenas administradores enviam mensagens • Saia quando quiser",
  metaPixelId: "840030328794637",
};
