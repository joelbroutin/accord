/**
 * Orgue de l'atelier de démonstration : des notes génériques, décrites simplement.
 * Prix, ténacités et puissances sont des valeurs d'exemple pour la démo.
 * Un vrai atelier importe son propre orgue avec les prix et les certificats IFRA de ses fournisseurs.
 */
import type { Family, Note } from "./types";

// nom | famille | note | ténacité (h) | impact | prix €/kg | limite IFRA d'exemple | description
type Row = [string, Family, Note, number, number, number, number | null, string];

export const DEMO_ORGAN: Row[] = [
  ["Bergamote", "hesperide", "tete", 1, 6, 95, 2, "Zeste lumineux, une touche de thé et de fleur."],
  ["Citron", "hesperide", "tete", 0.5, 6, 45, null, "Pétillant, frais, très volatil."],
  ["Mandarine", "hesperide", "tete", 1, 5, 80, null, "Juteuse et ensoleillée, un peu sucrée."],
  ["Pamplemousse", "hesperide", "tete", 0.8, 6, 70, null, "Acidulé, légèrement amer, très vivifiant."],
  ["Petit-grain", "hesperide", "tete", 2, 5, 60, null, "Feuilles d'oranger froissées, vert et boisé."],
  ["Lavande", "aromatique", "tete", 3, 6, 55, null, "Herbacée, propre, un peu camphrée."],
  ["Romarin", "aromatique", "tete", 2, 6, 40, null, "Garrigue, frais et résineux."],
  ["Menthe poivrée", "aromatique", "tete", 1.5, 8, 50, null, "Fraîcheur glacée, à doser avec prudence."],
  ["Basilic", "aromatique", "tete", 2, 7, 90, null, "Vert, anisé, un peu épicé."],
  ["Feuille de violette", "vert", "tete", 3, 8, 160, null, "Vert concombre, très puissant."],
  ["Galbanum", "vert", "tete", 4, 9, 180, null, "Vert intense, tige brisée, une goutte suffit."],
  ["Thé vert", "vert", "coeur", 5, 4, 110, null, "Doux, légèrement fumé, apaisant."],
  ["Figuier", "vert", "coeur", 6, 6, 120, null, "Feuille de figuier et lait de figue, vert et crémeux."],
  ["Rose", "floral", "coeur", 8, 7, 260, null, "Rose fraîche, un peu poudrée et citronnée."],
  ["Jasmin", "floral", "coeur", 10, 8, 320, null, "Solaire, opulent, légèrement fruité."],
  ["Fleur d'oranger", "floral", "coeur", 6, 7, 240, null, "Blanche, mielleuse, lumineuse."],
  ["Tubéreuse", "floral", "coeur", 12, 8, 340, null, "Crémeuse, capiteuse, très présente."],
  ["Muguet", "floral", "coeur", 6, 5, 90, null, "Clair, aérien, printanier."],
  ["Ylang-ylang", "floral", "coeur", 10, 7, 130, null, "Fleur exotique, crémeuse et banane."],
  ["Iris", "poudre", "coeur", 24, 5, 380, null, "Poudré, racine, rouge à lèvres."],
  ["Violette", "poudre", "coeur", 10, 5, 140, null, "Bonbon poudré et doux."],
  ["Mimosa", "poudre", "coeur", 12, 5, 280, null, "Pollen, miel, coton."],
  ["Poire", "fruite", "tete", 2, 6, 70, null, "Juteuse et croquante."],
  ["Cassis", "fruite", "coeur", 4, 8, 150, null, "Bourgeon de cassis, fruité et un peu soufré."],
  ["Pêche", "fruite", "coeur", 6, 6, 80, null, "Velouté, lactonique, gourmand."],
  ["Poivre rose", "epice", "tete", 2, 6, 140, null, "Pétillant, rosé, légèrement boisé."],
  ["Cardamome", "epice", "tete", 3, 7, 190, null, "Fraîche, aromatique, eucalyptée."],
  ["Cannelle", "epice", "coeur", 8, 8, 90, null, "Chaude, sucrée, à doser très légèrement."],
  ["Clou de girofle", "epice", "coeur", 10, 8, 60, null, "Épicé, sec, un peu médicinal."],
  ["Cèdre", "boise", "fond", 72, 4, 40, null, "Bois sec, crayon taillé."],
  ["Santal", "boise", "fond", 96, 4, 220, null, "Crémeux, laiteux, enveloppant."],
  ["Vétiver", "boise", "fond", 96, 6, 160, null, "Racines terreuses et fumées."],
  ["Patchouli", "boise", "fond", 120, 7, 75, null, "Terre humide, cacao, sous-bois."],
  ["Mousse de chêne", "boise", "fond", 72, 7, 260, 0.1, "Sous-bois, chypre, très réglementée."],
  ["Bois ambré", "boise", "fond", 120, 6, 90, null, "Bois sec, chaud et radiant."],
  ["Ambre", "ambre", "fond", 96, 5, 110, null, "Chaud, résineux, vanillé."],
  ["Benjoin", "ambre", "fond", 72, 4, 60, null, "Résine balsamique, vanillée."],
  ["Encens", "ambre", "fond", 48, 6, 140, null, "Résine fumée, église, mystique."],
  ["Labdanum", "ambre", "fond", 96, 6, 170, null, "Ambré, cuiré, presque animal."],
  ["Vanille", "gourmand", "fond", 120, 6, 280, null, "Gousse chaude et sucrée."],
  ["Fève tonka", "gourmand", "fond", 72, 6, 120, null, "Amande, foin, caramel."],
  ["Caramel", "gourmand", "fond", 48, 7, 60, null, "Sucre brûlé, praliné."],
  ["Café", "gourmand", "coeur", 12, 7, 150, null, "Grain torréfié, amer et chaleureux."],
  ["Musc blanc", "musque", "fond", 200, 4, 70, null, "Linge propre, doux, peau."],
  ["Musc poudré", "musque", "fond", 200, 4, 85, null, "Poudré, cotonneux, rassurant."],
  ["Accord cuir", "cuir", "fond", 72, 7, 130, null, "Cuir tanné, fumé, élégant."],
  ["Bouleau fumé", "cuir", "fond", 48, 9, 110, null, "Feu de bois, goudron, à manier avec soin."],
  ["Accord marin", "marin", "tete", 4, 8, 95, null, "Embruns, iode, air marin."],
  ["Algue", "marin", "coeur", 8, 7, 120, null, "Iodé, salé, minéral."],
  ["Sel marin", "marin", "coeur", 12, 5, 80, null, "Peau salée après la baignade."],
];
