/**
 * SBEUL PARTY v2.7 — Données de référence (Backend autoritaire)
 */

const LADDERS = {
  red:       { name: "Rouge",      hex: "#e53e3e", special: { 4: "bonus", 8: "event", 12: "bonus", 16: "trap" } },
  orange:    { name: "Orange",     hex: "#dd6b20", special: { 4: "bonus", 8: "event", 11: "bonus", 15: "trap" } },
  yellow:    { name: "Jaune",      hex: "#ecc94b", special: { 4: "bonus", 8: "event", 12: "bonus", 16: "trap" } },
  olive:     { name: "Olive",      hex: "#808000", special: { 3: "bonus", 7: "event", 11: "bonus", 15: "trap" } },
  darkgreen: { name: "Vert foncé", hex: "#2f855a", special: { 3: "bonus", 7: "event", 11: "bonus", 15: "trap" } },
  cyan:      { name: "Cyan",       hex: "#0bc5ea", special: { 4: "bonus", 8: "event", 12: "bonus", 16: "trap" } },
  darkblue:  { name: "Bleu foncé", hex: "#2b6cb0", special: { 3: "bonus", 7: "event", 11: "bonus", 15: "trap" } },
  purple:    { name: "Violet",     hex: "#805ad5", special: { 4: "bonus", 8: "event", 12: "bonus", 16: "trap" } },
  magenta:   { name: "Magenta",    hex: "#d53f8c", special: { 3: "trap",  7: "bonus", 11: "event", 15: "bonus" } },
  pink:      { name: "Rose",       hex: "#f687b3", special: { 3: "bonus", 7: "event", 11: "bonus", 15: "trap" } }
};

const WHEELS = {
  bonus: [
    { id: "boost",  label: "Coup de boost", desc: "+1 échelon immédiat !" },
    { id: "double", label: "Double Mise",   desc: "Jeton x+1 sur ton prochain gain de rôle." },
    { id: "shield", label: "Bouclier",      desc: "Protège du prochain recul ou Coup de frein." }
  ],
  trap: [
    { id: "slip",   label: "Glissade",          desc: "-2 échelons immédiats !" },
    { id: "brake",  label: "Coup de frein",     desc: "Paris verrouillés à la prochaine manche." },
    { id: "poison", label: "Cadeau empoisonné", desc: "-1 pour toi, +1 pour le dernier !" }
  ],
  event: [
    { id: "swap",       label: "Échange de places",     desc: "Échange ta hauteur avec un adversaire." },
    { id: "elevator",   label: "Ascenseur général",     desc: "Tout le monde avance de +1 !" },
    { id: "quake",      label: "Tremblement de terre",  desc: "Tous les adversaires reculent de -1 !" },
    { id: "pickpocket", label: "Pickpocket",            desc: "Vole 1 échelon au leader !" },
    { id: "coinflip",   label: "Quitte ou double",      desc: "Pile = +2, Face = -2 !" },
    { id: "bonusturn",  label: "Tour bonus",            desc: "Un tour supplémentaire en fin de rotation !" }
  ]
};

const MINIGAMES = {
  1:  { id: 1,  code: "verite",    name: "Vérité du Groupe",       cat: 1, betting: false, bgm: "bgm-social.mp3" },
  2:  { id: 2,  code: "potes",     name: "Tu Connais tes Potes ?", cat: 1, betting: false, bgm: "bgm-social.mp3" },
  3:  { id: 3,  code: "flappy",    name: "Flappy Climb",           cat: 2, betting: true,  bgm: "bgm-timer.mp3" },
  4:  { id: 4,  code: "reflexe",   name: "Réflexe Éclair",         cat: 2, betting: true,  bgm: "bgm-tension.mp3" },
  5:  { id: 5,  code: "memoire",   name: "Mémoire 9 Cartes",       cat: 2, betting: true,  bgm: "bgm-timer.mp3" },
  6:  { id: 6,  code: "chrono",    name: "Le Chrono Aveugle",      cat: 2, betting: true,  bgm: "bgm-tension.mp3" },
  7:  { id: 7,  code: "stroop",    name: "Piège des Couleurs",     cat: 2, betting: true,  bgm: "bgm-timer.mp3" },
  8:  { id: 8,  code: "calcul",    name: "Calcul Express",         cat: 2, betting: true,  bgm: "bgm-timer.mp3" },
  9:  { id: 9,  code: "funambule", name: "Le Funambule",           cat: 2, betting: true,  bgm: "bgm-timer.mp3" },
  10: { id: 10, code: "mime",      name: "Le Mime — Animaux",      cat: 3, betting: false, bgm: "bgm-social.mp3" },
  11: { id: 11, code: "pictionary",name: "Pictionary — Objets",    cat: 3, betting: false, bgm: "bgm-social.mp3" },
  12: { id: 12, code: "quiz",      name: "Quiz Buzzer Culture G",  cat: 3, betting: false, bgm: "bgm-duel.mp3" },
  13: { id: 13, code: "pfc",       name: "Pierre-Feuille-Ciseaux", cat: 4, betting: true,  bgm: "bgm-duel.mp3" },
  14: { id: 14, code: "clavier",   name: "Clavier Fou",            cat: 4, betting: true,  bgm: "bgm-duel.mp3" },
  15: { id: 15, code: "bombe",     name: "La Bombe",               cat: 4, betting: true,  bgm: "bgm-tension.mp3" }
};

// 25 questions — Jeu #1 Vérité du Groupe
const VERITE_QUESTIONS = [
  "Quelle est la pire excuse que tu aies inventée pour annuler une soirée ?",
  "As-tu déjà fait semblant de dormir pour éviter une corvée ou une discussion ?",
  "Quel est l'objet le plus inutile que tu aies acheté sur un coup de tête ?",
  "As-tu déjà mangé quelque chose tombé par terre après plus de 5 secondes ?",
  "Quelle chanson honteuse connais-tu par cœur ?",
  "As-tu déjà stalké un(e) ex ou un collègue pendant plus d'une heure ?",
  "Quel est le plus gros mensonge que tu aies raconté au travail ?",
  "As-tu déjà cassé quelque chose chez un pote sans jamais l'avouer ?",
  "Quelle est ta plus grosse peur totalement irrationnelle ?",
  "As-tu déjà envoyé un message compromettant à la mauvaise personne ?",
  "Quel est le pire cadeau que tu aies reçu en faisant semblant d'adorer ?",
  "As-tu déjà triché à un jeu de société en jurant que non ?",
  "Quelle est la chose la plus bizarre que tu fais quand tu es seul(e) ?",
  "As-tu déjà oublié l'anniversaire d'un proche et improvisé un mensonge ?",
  "Quel est ton plus gros moment de solitude en public ?",
  "As-tu déjà fait semblant de comprendre une blague que tu n'avais pas saisie ?",
  "Quel est le plat le plus raté que tu aies servi à des invités ?",
  "As-tu déjà gardé un objet emprunté en espérant que la personne l'oublie ?",
  "Quelle est ta pire habitude du matin ?",
  "As-tu déjà fait semblant d'être au téléphone pour éviter quelqu'un dans la rue ?",
  "Quel film ou série culte n'as-tu jamais vu en faisant croire que si ?",
  "As-tu déjà ri à un moment où il ne fallait absolument pas rire ?",
  "Quelle est la chose la plus chère que tu aies perdue ou cassée ?",
  "As-tu déjà jugé quelqu'un uniquement sur sa playlist musicale ?",
  "Quel est ton plus gros dossier de soirée encore avouable ici ?"
];

// 25 QCM — Jeu #2 Tu Connais tes Potes ?
const POTES_QCM = [
  { q: "En soirée, son réflexe numéro 1 c'est :", choices: ["Prendre le contrôle de la playlist", "S'installer près du buffet", "Lancer un débat absurde", "Disparaître sans dire au revoir"] },
  { q: "Son super-pouvoir caché serait :", choices: ["Lire dans les pensées", "Se téléporter", "Arrêter le temps", "Manger sans grossir"] },
  { q: "S'il/elle gagne 1 million demain :", choices: ["Tour du monde direct", "Maison + piscine + barbecue", "Tout claquer en un week-end", "Placer en bourse et ne rien dire"] },
  { q: "Sa boisson de survie en vacances :", choices: ["Bière bien fraîche", "Vin blanc sec", "Cocktail fluo", "Eau pétillante citron"] },
  { q: "Face à une araignée géante :", choices: ["Verre + feuille de papier", "Coup de chausson radical", "Hurlement et fuite", "Adoption immédiate"] },
  { q: "Son style de conduite :", choices: ["Pilote de rallye", "Papy prudent", "Râleur professionnel", "GPS dépendant à 100 %"] },
  { q: "Au karaoké à 2h du matin :", choices: ["Céline Dion à pleins poumons", "Tube années 80", "Rap approximatif", "Refuse catégoriquement le micro"] },
  { q: "Sa pire galère du quotidien :", choices: ["Perdre ses clés", "Oublier de recharger son tel", "Arriver en retard", "Se cogner le petit orteil"] },
  { q: "Son plat réconfort ultime :", choices: ["Raclette / Tartiflette", "Pizza 4 fromages", "Sushis à volonté", "Pâtes au beurre + fromage"] },
  { q: "Dans un film d'horreur, il/elle :", choices: ["Meurt en premier en allant voir le bruit", "Survie grâce à la chance", "Devient le tueur", "Prend la voiture et se barre dès la minute 2"] },
  { q: "Son réveil le matin :", choices: ["1 seul réveil, debout direct", "12 alarmes toutes les 3 minutes", "Réveillé avant le réveil", "Toujours à la bourre"] },
  { q: "En voyage, sa valise est :", choices: ["Bouclée 3 jours avant", "Faite en 10 minutes à l'arrache", "Trois fois trop lourde", "Un simple sac à dos"] },
  { q: "Son pire défaut assumé :", choices: ["Mauvaise foi olympique", "Impatience chronique", "Gourmandise extrême", "Tête en l'air"] },
  { q: "Au restaurant, il/elle choisit :", choices: ["En 2 secondes chrono", "Après 20 minutes d'hésitation", "La même chose que son voisin", "Le plat le plus bizarre de la carte"] },
  { q: "Son rapport au bricolage :", choices: ["MacGyver certifié", "Tuto YouTube obligatoire", "Gros scotch et prière", "Appelle un pro direct"] },
  { q: "Si son téléphone tombe dans les toilettes :", choices: ["Plonge la main sans réfléchir", "Riz pendant 48h", "Crise de panique", "Prétexte pour en acheter un neuf"] },
  { q: "Son sport préféré :", choices: ["Canapé olympique", "Rando / Nature", "Sport de raquette ou ballon", "Salle de sport intense"] },
  { q: "En cas d'apocalypse zombie :", choices: ["Chef de clan stratège", "Pilleur de supermarché", "Planqué dans un bunker", "Mordu dès le premier jour"] },
  { q: "Son humeur sans café/thé le matin :", choices: ["Ours mal léché", "Zombie silencieux", "Bizarrement en forme", "Ne boit ni café ni thé"] },
  { q: "Au jeu de société, il/elle est :", choices: ["Stratège impitoyable", "Mauvais perdant", "Là juste pour l'apéro", "Lit jamais les règles"] },
  { q: "Sa destination de rêve :", choices: ["Plage paradisiaque", "Road trip sauvage", "Grande métropole", "Chalet à la montagne"] },
  { q: "Son budget mensuel le plus absurde :", choices: ["Restos & apéros", "Gadgets & tech", "Vêtements & pompes", "Livraisons à domicile"] },
  { q: "Quand quelqu'un raconte un potin :", choices: ["Veut TOUS les détails", "Fait semblant de s'en foutre mais écoute", "Balance un dossier encore pire", "Oublie tout 5 minutes après"] },
  { q: "Son talent totalement inutile :", choices: ["Imitations douteuses", "Culture pop encyclopédique", "Retenir des blagues nulles", "Dormir n'importe où"] },
  { q: "À 80 ans, il/elle sera :", choices: ["Papy/Mamie rock'n'roll", "Champion de pétanque", "Râleur de comptoir", "Expatrié au soleil"] }
];

// 50 animaux — Jeu #10 Le Mime
const MIME_ANIMALS = [
  "Girafe", "Pingouin", "Kangourou", "Éléphant", "Singe", "Crocodile", "Flamant rose", "Poule", "Crabe", "Serpent",
  "Ours", "Lapin", "Grenouille", "Lion", "Chauve-souris", "Tortue", "Autruche", "Requin", "Moustique", "Chien",
  "Chat", "Cheval", "Vache", "Cochon", "Mouton", "Canard", "Hibou", "Aigle", "Pieuvre", "Dauphin",
  "Baleine", "Phoque", "Caméléon", "Hérisson", "Écureuil", "Castor", "Renard", "Loup", "Cerf", "Sanglier",
  "Paon", "Perroquet", "Abeille", "Araignée", "Escargot", "Paresseux", "Gorille", "Chameau", "Zèbre", "Rhinocéros"
];

// 50 objets — Jeu #11 Pictionary
const PICTIONARY_OBJECTS = [
  "Parapluie", "Grille-pain", "Brosse à dents", "Vélo", "Lunettes", "Guitare", "Téléphone", "Micro-ondes", "Ciseaux", "Marteau",
  "Échelle", "Chaise", "Lampe", "Montre", "Clé", "Cadenas", "Bouteille", "Verre", "Fourchette", "Casserole",
  "Aspirateur", "Fer à repasser", "Machine à laver", "Télévision", "Ordinateur", "Casque audio", "Appareil photo", "Valise", "Sac à dos", "Chapeau",
  "Chaussure", "Chaussette", "Cravate", "Bague", "Couronne", "Épée", "Bouclier", "Boussole", "Jumelles", "Télescope",
  "Fusée", "Avion", "Bateau", "Voiture", "Train", "Ballon", "Raquette", "Skateboard", "Tente", "Bougie"
];

// 50 questions — Jeu #12 Quiz Buzzer Culture Générale
const QUIZ_QUESTIONS = [
  { q: "Quelle est la capitale de l'Australie ?", a: ["canberra"] },
  { q: "Combien de côtés possède un hexagone ?", a: ["6", "six"] },
  { q: "Quel est le symbole chimique de l'or ?", a: ["au"] },
  { q: "Qui a peint la Joconde ?", a: ["leonard de vinci", "de vinci", "vinci", "da vinci"] },
  { q: "Quelle planète est surnommée la planète rouge ?", a: ["mars"] },
  { q: "En quelle année l'homme a-t-il marché sur la Lune ?", a: ["1969"] },
  { q: "Quel est le plus grand océan du monde ?", a: ["pacifique", "ocean pacifique"] },
  { q: "Combien y a-t-il de joueurs sur le terrain dans une équipe de rugby à XV ?", a: ["15", "quinze"] },
  { q: "Quel animal est le symbole de la marque Ferrari ?", a: ["cheval", "cheval cabre"] },
  { q: "Quelle ville italienne est célèbre pour ses canaux et gondoles ?", a: ["venise"] },
  { q: "Qui a écrit 'Les Misérables' ?", a: ["victor hugo", "hugo"] },
  { q: "Quel gaz respirons-nous principalement dans l'air (78 %) ?", a: ["azote", "diazote"] },
  { q: "Combien de touches compte un piano standard ?", a: ["88"] },
  { q: "Quel pays a remporté la Coupe du monde de football 2018 ?", a: ["france", "la france"] },
  { q: "Quel est le plus long fleuve de France ?", a: ["loire", "la loire"] },
  { q: "Quelle est la capitale du Japon ?", a: ["tokyo"] },
  { q: "Combien de minutes y a-t-il dans une journée ?", a: ["1440"] },
  { q: "Qui est le dieu grec de la mer ?", a: ["poseidon"] },
  { q: "Quel métal est liquide à température ambiante ?", a: ["mercure"] },
  { q: "Dans quel pays se trouve le Machu Picchu ?", a: ["perou", "le perou"] },
  { q: "Quel est le prénom du frère de Mario chez Nintendo ?", a: ["luigi"] },
  { q: "Combien de départements compte la France métropolitaine ?", a: ["96"] },
  { q: "Quelle est la langue officielle du Brésil ?", a: ["portugais", "le portugais"] },
  { q: "Qui a chanté 'Bohemian Rhapsody' ?", a: ["queen", "freddie mercury"] },
  { q: "Quel est le plus haut sommet du monde ?", a: ["everest", "mont everest"] },
  { q: "Combien de pattes possède une araignée ?", a: ["8", "huit"] },
  { q: "Quelle est la capitale du Canada ?", a: ["ottawa"] },
  { q: "Quel organe pompe le sang dans le corps humain ?", a: ["coeur", "le coeur"] },
  { q: "En quelle année est tombé le mur de Berlin ?", a: ["1989"] },
  { q: "Quel est le nom du chien de Tintin ?", a: ["milou"] },
  { q: "Quelle planète possède les anneaux les plus visibles ?", a: ["saturne"] },
  { q: "Qui a inventé l'ampoule électrique (la plus célèbre) ?", a: ["thomas edison", "edison"] },
  { q: "Quel est l'ingrédient principal du guacamole ?", a: ["avocat", "lavocat"] },
  { q: "Combien de couleurs composent l'arc-en-ciel classique ?", a: ["7", "sept"] },
  { q: "Dans quelle ville se trouve la Sagrada Familia ?", a: ["barcelone"] },
  { q: "Quel est le pays d'origine des sushis ?", a: ["japon", "le japon"] },
  { q: "Quel est le plus petit os du corps humain ?", a: ["etrier", "letrier"] },
  { q: "Qui a réalisé le film 'Titanic' ?", a: ["james cameron", "cameron"] },
  { q: "Quel est le symbole chimique de l'eau ?", a: ["h2o"] },
  { q: "Combien de zéros y a-t-il dans un milliard ?", a: ["9", "neuf"] },
  { q: "Quelle est la capitale de l'Espagne ?", a: ["madrid"] },
  { q: "Quel mammifère est capable de voler activement ?", a: ["chauve-souris", "chauve souris"] },
  { q: "Qui a peint 'La Nuit étoilée' ?", a: ["van gogh", "vincent van gogh"] },
  { q: "Quel sport pratique-t-on à Roland-Garros ?", a: ["tennis", "le tennis"] },
  { q: "Quelle est la monnaie du Royaume-Uni ?", a: ["livre", "livre sterling"] },
  { q: "Combien de dents a un adulte en moyenne ?", a: ["32"] },
  { q: "Quel continent est le plus vaste ?", a: ["asie", "lasie"] },
  { q: "Dans Harry Potter, quelle est la maison de Drago Malefoy ?", a: ["serpentard"] },
  { q: "Quel est le nom du célèbre détective créé par Arthur Conan Doyle ?", a: ["sherlock holmes", "holmes"] },
  { q: "Quelle est la capitale de l'Islande ?", a: ["reykjavik"] }
];

// 25 phrases — Jeu #14 Clavier Fou (vérification stricte)
const CLAVIER_PHRASES = [
  "Attention, ce pigeon a volé mon croissant !",
  "Qui a mis du gros scotch sur la centrale ?",
  "Même un pingouin court plus vite que toi !",
  "Arrête de râler, c'est juste un jeu de soirée.",
  "J'ai perdu mes clés dans le frigo, encore !",
  "Un lama en slip kangourou, c'est très chic.",
  "Ne clique surtout pas sur le bouton rouge !",
  "Bravo, tu viens de réveiller tout l'immeuble.",
  "Le fromage fondu règle 99 % des problèmes !",
  "Pourquoi y a-t-il un cactus dans la douche ?",
  "C'est l'heure de l'apéro, pose ce téléphone !",
  "Mon voisin joue du tuba à trois heures du mat.",
  "La mauvaise foi est un sport olympique ici.",
  "Tu bluffes Martoni, ça se voit à ton nez !",
  "Jamais deux sans trois, surtout les glissades.",
  "Où est passé le dernier rouleau de papier ?",
  "Ce chrono est truqué, j'en suis sûr et certain !",
  "Un petit pas pour toi, une chute pour l'ego.",
  "Les chaussettes dépareillées portent bonheur !",
  "Qui a encore caché la télécommande du salon ?",
  "Attention aux rafales, ça souffle fort ce soir !",
  "J'aurais dû parier contre toi dès le début.",
  "Un vrai chef ne rate jamais sa mayonnaise !",
  "Tout s'ésbouz quand la bombe commence à fumer !",
  "Dernier virage avant le sommet de l'échelle !"
];

module.exports = {
  LADDERS,
  WHEELS,
  MINIGAMES,
  VERITE_QUESTIONS,
  POTES_QCM,
  MIME_ANIMALS,
  PICTIONARY_OBJECTS,
  QUIZ_QUESTIONS,
  CLAVIER_PHRASES
};
