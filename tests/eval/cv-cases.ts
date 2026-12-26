/** Invented CVs and ads of realistic length, to measure whether /offre gives the same score twice (scripts/evaluate-cv.mts). */
const FORMULATION = `Ingénieur R&D formulation cosmétique (F/H) - CDI - Lyon
PME de 120 personnes spécialisée dans les soins de la peau, nous renforçons notre laboratoire.
Vos missions
- Concevoir et optimiser des formules de crèmes et de sérums, de la paillasse au pilote
- Conduire les essais de stabilité et de compatibilité
- Rédiger les dossiers techniques et les rapports d'essais
- Suivre la transposition industrielle avec la production
- Encadrer un technicien de laboratoire
Votre profil
- Doctorat ou diplôme d'ingénieur en chimie, physico-chimie ou formulation
- Au moins deux ans d'expérience en formulation, idéalement en cosmétique
- Maîtrise de la rhéologie et de la caractérisation des émulsions
- Connaissance des plans d'expériences
- Anglais professionnel, écrit et oral
- La connaissance du règlement cosmétique européen (CE) 1223/2009 est un plus
- La pratique d'un logiciel statistique (Minitab, JMP) serait appréciée
Rigueur, autonomie et esprit d'équipe. Tickets restaurant, mutuelle, un jour de télétravail.`;
const DATA = `Data Scientist, Clinical Research - Paris - Permanent contract
We are a contract research organisation running studies in oncology and cardiology.
What you will do
- Build and validate statistical and machine learning models on clinical trial data
- Write reproducible analysis pipelines in Python and SQL
- Present results to clinicians and to sponsors
- Contribute to statistical analysis plans
What we look for
- Master's degree or PhD in statistics, bioinformatics, epidemiology or a related field
- 3+ years of experience analysing health data
- Strong Python (pandas, scikit-learn) and SQL
- Solid knowledge of survival analysis and mixed models
- Fluent English; French is a plus
- Experience with SAS or CDISC standards is a plus
- Knowledge of GDPR and data protection for health data
Curious, organised and a good communicator.`;

const CHEMIST = `Docteure en physico-chimie
EXPÉRIENCE
Post-doctorante, laboratoire public de physico-chimie, Lyon, 2024 - 2026
- Formulation d'émulsions huile dans eau stabilisées par des polymères naturels
- Rhéologie sur rhéomètre rotatif, granulométrie laser, microscopie optique
- Plans d'expériences (Box-Behnken) pour réduire la teneur en tensioactif
- Encadrement d'une technicienne et de deux stagiaires de master
Doctorante, université de Lyon, 2020 - 2023
- Thèse sur la stabilité d'émulsions concentrées : essais de vieillissement accéléré à 4, 25 et 40 °C pendant six mois
- Projet mené avec un fabricant de matières premières cosmétiques, rapports trimestriels au partenaire
FORMATION
Doctorat de physico-chimie, 2023. Master de chimie, parcours formulation, 2020
COMPÉTENCES
JMP, R (statistiques), Excel, rédaction de protocoles
LANGUES
Français langue maternelle, anglais C1 (deux articles et trois présentations en congrès international)`;
const BIOINFO = `Doctorant en bio-informatique, soutenance prévue en mars 2027
EXPÉRIENCE
Doctorant, institut de recherche sur le cancer, Paris, depuis octobre 2023
- Analyse de données de séquençage de 400 patients atteints d'un cancer du sein
- Modèles de survie (Cox, Kaplan-Meier) reliant l'expression des gènes au pronostic
- Pipelines reproductibles en Python (pandas, scikit-learn) et Snakemake, code versionné avec git
- Présentation mensuelle des résultats aux cliniciens du service
Stage de master, CHU, 2023, six mois : base de données de patients, requêtes SQL
FORMATION
Master de bio-informatique, 2023. Licence de biologie, 2021
COMPÉTENCES
Python, R, SQL, Linux, git. Statistiques : régression, modèles mixtes, tests multiples
LANGUES
Français langue maternelle, anglais courant (rédaction de la thèse en anglais)`;
const HISTORIAN = `Docteur en histoire contemporaine
EXPÉRIENCE
Chargé de cours, université de Lille, 2021 - 2024 : 64 heures par an en licence, corrections, jurys
Doctorant, 2018 - 2022 : thèse sur les mutuelles ouvrières, dépouillement de quatre fonds d'archives départementales
Commissaire d'une exposition au musée municipal, 2023 : budget de 15 000 euros, trois prestataires, 4 000 visiteurs
FORMATION
Doctorat d'histoire, 2022. Master d'histoire, 2018
COMPÉTENCES
Rédaction, Zotero, Excel, prise de parole en public
LANGUES
Français langue maternelle, anglais lu, allemand B1`;

/** min and max were written before the first run, from a reading of the ad and the CV. */
export const cvCases = [
  { id: 'chemist-formulation', lang: 'fr', ad: FORMULATION, cv: CHEMIST, min: 65, max: 95 },
  { id: 'bioinfo-formulation', lang: 'fr', ad: FORMULATION, cv: BIOINFO, min: 10, max: 45 },
  { id: 'historian-formulation', lang: 'fr', ad: FORMULATION, cv: HISTORIAN, min: 0, max: 25 },
  { id: 'bioinfo-data', lang: 'fr', ad: DATA, cv: BIOINFO, min: 65, max: 95 },
  { id: 'chemist-data', lang: 'fr', ad: DATA, cv: CHEMIST, min: 5, max: 45 },
] as const;
