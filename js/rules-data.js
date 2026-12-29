/**
 * SBEUL PARTY — Données partagées : Mini-jeux, Règles pré-jeu & Bonus persistants
 */

export const MINIGAME_LIST = [
  { id: 1,  name: "1. Vérité du Groupe",        thumb: "thumb-01.webp" },
  { id: 2,  name: "2. Tu Connais tes Potes ?",  thumb: "thumb-02.webp" },
  { id: 3,  name: "3. Flappy Climb",            thumb: "thumb-03.webp" },
  { id: 4,  name: "4. Réflexe Éclair",          thumb: "thumb-04.webp" },
  { id: 5,  name: "5. Mémoire 9 Cartes",        thumb: "thumb-05.webp" },
  { id: 6,  name: "6. Le Chrono Aveugle",       thumb: "thumb-06.webp" },
  { id: 7,  name: "7. Piège des Couleurs",      thumb: "thumb-07.webp" },
  { id: 8,  name: "8. Calcul Express",          thumb: "thumb-08.webp" },
  { id: 9,  name: "9. Le Funambule",            thumb: "thumb-09.webp" },
  { id: 10, name: "10. Le Mime — Animaux",      thumb: "thumb-10.webp" },
  { id: 11, name: "11. Pictionary — Objets",    thumb: "thumb-11.webp" },
  { id: 12, name: "12. Quiz Buzzer",            thumb: "thumb-12.webp" },
  { id: 13, name: "13. Pierre-Feuille-Ciseaux", thumb: "thumb-13.webp" },
  { id: 14, name: "14. Clavier Fou",            thumb: "thumb-14.webp" },
  { id: 15, name: "15. La Bombe",               thumb: "thumb-15.webp" }
];

export const BONUS_INFO = {
  shield: {
    key: "shield",
    label: "Bouclier",
    icon: "assets/ui/badge-shield.png",
    emoji: "🛡️",
    cls: "is-shield",
    rule: "Absorbe automatiquement le prochain recul (mini-jeu raté, pari perdu ou effet de roue piège/événement).",
    note: "Se brise à la première attaque bloquée. Ne se déclenche pas si tu es déjà à l'échelon 0. Annule aussi Coup de frein si tiré à la roue."
  },
  double: {
    key: "double",
    label: "Double Mise",
    icon: "assets/ui/badge-double.png",
    emoji: "×2",
    cls: "is-double",
    rule: "Ajoute +1 échelon bonus sur le prochain mini-jeu où tu gagnes des échelons grâce à ton rôle.",
    note: "Consommé dès ce gain positif. Ne s'applique pas sur un gain de pari."
  },
  brake: {
    key: "brake",
    label: "Coup de frein",
    icon: "assets/ui/badge-brake.png",
    emoji: "🛑",
    cls: "is-brake",
    rule: "Malus : lors de la prochaine phase de paris où tu es parieur, ton pari est verrouillé et tu ne peux pas miser.",
    note: "Consommé automatiquement après ce tour de pari. Bloqué immédiatement si tu possèdes un Bouclier."
  },
  bonusturn: {
    key: "bonusturn",
    label: "Tour Bonus",
    icon: null,
    emoji: "⚡",
    cls: "is-bonusturn",
    rule: "Tu rejoueras en tant que joueur actif à la fin du cycle de tours en cours.",
    note: "Si plusieurs joueurs obtiennent un Tour Bonus, ils sont joués dans l'ordre d'obtention."
  }
};

export const MINIGAME_RULES = {
  1: {
    category: "Social & Bluff",
    bg: "assets/minigames/bg-social-tv.webp",
    goal: "Convaincs les autres que tu dis la vérité — ou fais passer ton bluff !",
    how: [
      "Le joueur actif répond à la question affichée sur la TV (30 s à l'oral).",
      "À 2 joueurs : l'actif verrouille d'abord secrètement Vérité ou Bluff (10 s).",
      "Les autres votent ensuite Sincère ou Bluff depuis leur téléphone (15 s)."
    ],
    scoring: "3+ joueurs : majorité Sincère = +2 actif / +1 votants Sincère · majorité Bluff = +1 votants Bluff · égalité = +1 actif. 2 joueurs : démasqué = +2 adversaire, sinon +2 actif."
  },
  2: {
    category: "Social & Potes",
    bg: "assets/minigames/bg-social-tv.webp",
    goal: "À quel point tes potes te connaissent vraiment ?",
    how: [
      "Le joueur actif choisit secrètement sa vraie réponse au QCM (15 s).",
      "Les autres joueurs tentent ensuite de deviner ce qu'il a choisi (15 s)."
    ],
    scoring: "+1 échelon par joueur qui trouve la bonne réponse. Le joueur actif gagne +2 si strictement plus de la moitié trouve (ou si l'adversaire trouve à 2 joueurs)."
  },
  3: {
    category: "Solo & Sabotage",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Franchis 10 obstacles d'affilée sans te crasher !",
    how: [
      "Tape sur ton téléphone pour faire monter ton personnage et passer entre les obstacles.",
      "À 2 joueurs, l'adversaire peut saboter la visibilité / l'ambiance pendant le vol.",
      "À 3+ joueurs, les autres parient sur Réussite ou Échec avant le départ (5 s)."
    ],
    scoring: "10 obstacles franchis = +2 actif. Crash = 0 (à 2 joueurs : +1 Saboteur). Parieurs : +1 si bon pari, -1 sinon."
  },
  4: {
    category: "Solo & Piège",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Appuie le plus vite possible… mais uniquement quand le signal passe au VERT !",
    how: [
      "Un Piégeur choisit quand déclencher le vert (sinon passage auto à 15 s) et peut envoyer des faux flashs orange.",
      "Une fois le signal vert affiché, le joueur actif a 800 ms max pour buzzer.",
      "À 3+ joueurs, les autres parient sur Réussite ou Échec avant le départ (5 s)."
    ],
    scoring: "Réflexe valide = +2 actif. Faux départ, piège ou trop lent = -1 actif et +1 Piégeur. Parieurs : +1 / -1."
  },
  5: {
    category: "Solo & Mémoire",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Mémorise les 9 cartes puis retrouve l'emplacement exact des 2 cartes cibles !",
    how: [
      "Observe bien la grille de 9 cartes avant qu'elles ne soient retournées.",
      "Retrouve et valide les 2 cartes demandées dans le temps imparti (90 s max).",
      "Les autres joueurs parient sur Réussite ou Échec avant la manche (5 s)."
    ],
    scoring: "2/2 trouvées = +2 actif. Sinon 0. Parieurs : +1 si bon pari, -1 sinon."
  },
  6: {
    category: "Solo & Sabotage",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Arrête le chrono invisible le plus près possible de 10,00 secondes !",
    how: [
      "Le compteur est caché : compte dans ta tête et appuie sur STOP au bon moment.",
      "Marge de tolérance : ±0,75 s (entre 9,25 s et 10,75 s).",
      "À 2 joueurs, l'adversaire peut brouiller l'écran avec de faux chronos (1,5 s de recharge)."
    ],
    scoring: "Dans la tolérance = +2 actif. Sinon 0 (à 2 joueurs : +1 Saboteur). Parieurs (3+) : +1 / -1."
  },
  7: {
    category: "Solo & Sabotage",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Sélectionne la couleur de l'ENCRE (pas le mot écrit) sur 5 mots d'affilée !",
    how: [
      "Enchaîne 5 bonnes réponses sans aucune erreur.",
      "Un Saboteur peut brouiller la vision pendant 2 s (recharge de 4 s).",
      "À 3+ joueurs, les autres parient sur Réussite ou Échec avant le départ (5 s)."
    ],
    scoring: "5/5 sans faute = +2 actif. Erreur = 0 (à 2 joueurs : +1 Saboteur). Parieurs (3+) : +1 / -1."
  },
  8: {
    category: "Solo & Sabotage",
    bg: "assets/minigames/bg-arcade-tv.webp",
    goal: "Résous 5 calculs mentaux d'affilée en moins de 15 secondes !",
    how: [
      "Tape la bonne réponse à chaque opération sans te tromper.",
      "Un Saboteur peut mélanger l'ordre des boutons de réponse (recharge de 4 s).",
      "À 3+ joueurs, les autres parient sur Réussite ou Échec avant le départ (5 s)."
    ],
    scoring: "5 calculs réussis = +2 actif. Erreur ou chrono écoulé = 0 (à 2 joueurs : +1 Saboteur). Parieurs (3+) : +1 / -1."
  },
  9: {
    category: "Solo & Sabotage",
    bg: "assets/minigames/bg-funambule-tv.webp",
    goal: "Garde l'équilibre sur le fil pendant 12 secondes sans tomber !",
    how: [
      "Corrige l'inclinaison avec les flèches gauche et droite sur ton téléphone.",
      "À 2 joueurs, l'adversaire dispose de 4 rafales de vent pour te déstabiliser.",
      "À 3+ joueurs, les autres parient sur Réussite ou Échec avant le départ (5 s)."
    ],
    scoring: "Équilibre tenu 12 s = +2 actif. Chute = 0 (à 2 joueurs : +1 Saboteur). Parieurs (3+) : +1 / -1."
  },
  10: {
    category: "Collectif",
    bg: "assets/minigames/bg-social-tv.webp",
    goal: "Fais deviner l'animal secret affiché sur ton téléphone sans faire aucun bruit !",
    how: [
      "Le joueur actif mime l'animal (90 s max), interdit de parler ou bruiter.",
      "Les autres tapent leurs propositions sur leur téléphone (3 essais max chacun).",
      "Les légères fautes d'orthographe et phonétiques sont tolérées."
    ],
    scoring: "3+ joueurs : 1ᵉʳ qui trouve = +2, suivants = +1 · actif = +2 si strictement plus de la moitié trouve. 2 joueurs : +2 chacun si trouvé."
  },
  11: {
    category: "Collectif",
    bg: "assets/minigames/bg-social-tv.webp",
    goal: "Dessine l'objet secret sur ton téléphone pour le faire deviner aux autres !",
    how: [
      "Le dessin du joueur actif apparaît en direct sur la TV (90 s max).",
      "Les autres tapent leurs propositions sur leur téléphone (3 essais max chacun).",
      "Les légères fautes d'orthographe et phonétiques sont tolérées."
    ],
    scoring: "3+ joueurs : 1ᵉʳ qui trouve = +2, suivants = +1 · actif = +2 si strictement plus de la moitié trouve. 2 joueurs : +2 chacun si trouvé."
  },
  12: {
    category: "Collectif & Rapidité",
    bg: "assets/minigames/bg-duel-tv.webp",
    goal: "Buzze avant les autres et enchaîne les bonnes réponses au quiz !",
    how: [
      "Nombre de questions : nombre de joueurs + 1.",
      "15 s pour buzzer, puis 10 s pour taper la réponse (orthographe tolérée).",
      "Points internes : +2 pts en direct, +1 pt après l'erreur d'un autre joueur (1 seul buzz par joueur et par question)."
    ],
    scoring: "1ᵉʳ : +3 actif / +2 autre · 2ᵉ (3+ joueurs) : +2 actif / +1 autre · dernier : -1 actif / 0 autre (2 joueurs : 2ᵉ = -1 actif / 0 autre). Égalité générale = 0 pour tous."
  },
  13: {
    category: "Duel",
    bg: "assets/minigames/bg-duel-tv.webp",
    goal: "Bats ton adversaire en duel de Pierre-Feuille-Ciseaux (premier à 2 victoires) !",
    how: [
      "À 3+ joueurs, le joueur actif choisit son adversaire (15 s, sinon aléatoire), puis les autres parient (5 s).",
      "Chaque manche, les 2 duellistes verrouillent leur geste secrètement (15 s max, sinon aléatoire).",
      "5 manches maximum avec révélation face à face entre chaque manche."
    ],
    scoring: "Vainqueur du duel = +2 échelons. Égalité après 5 manches = 0 et paris annulés. Parieurs (3+) : +1 / -1."
  },
  14: {
    category: "Duel",
    bg: "assets/minigames/bg-duel-tv.webp",
    goal: "Recopie la phrase affichée EXACTEMENT et plus vite que ton adversaire !",
    how: [
      "Le joueur actif affronte un adversaire tiré au sort (35 s max).",
      "Majuscules, accents et ponctuation vérifiés strictement — copier-coller bloqué !",
      "À 3+ joueurs, les autres parient sur le vainqueur avant le départ (5 s)."
    ],
    scoring: "Premier à valider sans aucune erreur = +2 échelons. Parieurs (3+) : +1 / -1."
  },
  15: {
    category: "Survie",
    bg: "assets/minigames/bg-bomb-tv.webp",
    goal: "Pompe la bombe de 1 à 3 fois puis passe-la sans la faire exploser sur toi !",
    how: [
      "2 à 4 participants se passent la bombe tour à tour (10 s par action).",
      "À ton tour, pompe au moins 1 fois, puis choisis de pomper encore (jusqu'à 3 fois max) ou de passer la bombe.",
      "Au 3ᵉ pompage, elle passe automatiquement au suivant. Le seuil d'explosion est secret !",
      "S'il y a des spectateurs (>4 joueurs), ils parient sur la victime avant la manche (5 s)."
    ],
    scoring: "Victime : -2 si joueur actif, 0 sinon. Survivants : +2 si joueur actif, +1 sinon. Parieurs : +1 / -1."
  }
};

export function getRoleInfo(gameId, role, is2P) {
  switch (role) {
    case "active":
      return { cls: "is-active", label: "★ Ton rôle : Joueur actif (tu lances la manche)" };
    case "trapper":
      return { cls: "is-trapper", label: "😈 Ton rôle : Piégeur (déclenche le vert & faux flashs)" };
    case "saboteur":
      return {
        cls: "is-saboteur",
        label: gameId === 7
          ? "😈 Ton rôle : Saboteur (brouille la vue)"
          : gameId === 8
            ? "😈 Ton rôle : Saboteur (mélange les touches)"
            : gameId === 9
              ? "💨 Ton rôle : Saboteur (rafales de vent)"
              : "😈 Ton rôle : Saboteur (perturbe le joueur actif)"
      };
    case "duelist":
      return { cls: "is-duelist", label: "⚔️ Ton rôle : Duelliste (tu affrontes le joueur actif)" };
    case "participant":
      return { cls: "is-participant", label: "💣 Ton rôle : Participant (survis à la bombe !)" };
    case "candidate":
      return { cls: "is-duelist", label: "⚔️ Ton rôle : Adversaire potentiel ou parieur" };
    case "bettor":
      return { cls: "is-bettor", label: "🎰 Ton rôle : Parieur (+1 / -1 selon le résultat)" };
    default:
      if (gameId === 10 || gameId === 11) {
        return { cls: "is-duelist", label: "🔎 Ton rôle : Devineur (3 essais max)" };
      }
      if (gameId === 12) {
        return { cls: "is-duelist", label: "🔔 Ton rôle : Candidat au buzzer" };
      }
      if (gameId === 1) {
        return { cls: "is-duelist", label: is2P ? "🕵️ Ton rôle : Détective" : "🗳️ Ton rôle : Votant (Sincère ou Bluff)" };
      }
      if (gameId === 2) {
        return { cls: "is-duelist", label: "🤔 Ton rôle : Devineur" };
      }
      return { cls: "is-duelist", label: "🎮 Ton rôle : Joueur" };
  }
}
