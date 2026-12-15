/**
 * Configuração dos capítulos do Playbook Comercial — Nexsyn
 *
 * Para adicionar novos capítulos no futuro:
 * 1. Coloque a(s) imagem(ns) PNG dentro da pasta `assets/`.
 * 2. Adicione um novo item ao array `BOOK_CONFIG.chapters` abaixo:
 *    - Capítulo de 1 página:  image: "assets/CAP-XX-NOME.png"
 *    - Capítulo de 2+ páginas: images: ["assets/CAP-XX-PAG01.png", "assets/CAP-XX-PAG02.png"]
 *    O livro ajusta automaticamente o sumário, a numeração e os spreads!
 */
window.BOOK_CONFIG = {
  title: "Playbook Comercial",
  subtitle: "Mentoria Nexsyn",
  tagline: "O Guia Ilustrado do Closer Profissional",
  frontCover: "assets/capa-frente.jpg",
  backCover: "assets/capa-verso.jpg",
  chapters: [
    {
      number: "01",
      title: "Mentalidade do Closer",
      image: "assets/CAP-01-MENTALIDADE DO CLOSER.png"
    },
    {
      number: "02",
      title: "A Lógica de uma Venda",
      image: "assets/CAP-02-A LOGICA DE UMA VENDA.png"
    },
    {
      number: "03",
      title: "O Que Realmente Motiva uma Compra",
      image: "assets/CAP-03-O QUE REALMENTE MOTIVA UMA COMPRA.png"
    },
    {
      number: "04",
      title: "Perfis Comportamentais",
      image: "assets/CAP-04-PERFIS COMPORTAMENTAIS.png"
    },
    {
      number: "05",
      title: "Comunicação Comercial",
      image: "assets/CAP-05-COMUNICACAO-COMERCIAL.png"
    },
    {
      number: "06",
      title: "Checklist da Reunião Comercial",
      image: "assets/CAP-06-CHECKLIST-REUNIÃO COMERCIAL.png"
    },
    {
      number: "07",
      title: "A Lógica do SPIN Selling",
      image: "assets/CAP-07-A LOGICA DO SPIN SELLING.png"
    },
    {
      number: "08",
      title: "Diagnóstico que Gera Decisão",
      image: "assets/CAP-08-DIAGNOSTICO QUE GERA DECISÃO.png"
    },
    {
      number: "09",
      title: "Combinado",
      image: "assets/CAP-09-COMBINADO.png"
    },
    {
      number: "10",
      title: "Apresentação",
      image: "assets/CAP-10-APRESENTACAO.png"
    },
    {
      number: "11",
      title: "Como Mostrar Valor de Verdade",
      image: "assets/CAP-11-COMO MOSTRAR VALOR DE VERDADE.png"
    },
    {
      number: "12",
      title: "Anatomia e Contorno de Objeção",
      image: "assets/CAP-12-ANATOMIA E CONTORNO DE OBJEÇÃO.png"
    },
    {
      number: "13",
      title: "Objeções Comuns e Como Superá-las",
      images: [
        "assets/CAP-13-PAG01.png",
        "assets/CAP-13-PAG02.png"
      ]
    },
    {
      number: "14",
      title: "Fechamento e Próximos Passos",
      images: [
        "assets/capitulo_14_pagina_1.png",
        "assets/capitulo_14_pagina_2.png"
      ]
    },
    {
      number: "15",
      title: "Organização e Acompanhamento no CRM",
      images: [
        "assets/CAP-15-PAG01.png",
        "assets/CAP-15-PAG02.png"
      ]
    }
  ]
};
