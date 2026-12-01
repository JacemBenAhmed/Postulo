import type { CvLanguage, SectionId } from '../../../contracts';

/** Placeholder content for a new CV, per language. LaTeX-safe (no unescaped & % $ # _). */
export interface SampleContent {
  name: string;
  title: string;
  city: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  summary: string;
  jobs: { role: string; company: string; city: string; from: [number, number]; to: [number, number] | null; bullets: string[] }[];
  projects: { name: string; desc: string; tech: string }[];
  education: { degree: string; school: string; city: string; from: [number, number]; to: [number, number]; detail: string }[];
  skills: [string, string][];
  languages: [string, string][];
  certifications: string[];
  interests: string;
  present: string;
  months: string[];
  personal: {
    dateOfBirth: [string, string];
    nationality: [string, string];
    maritalStatus: [string, string];
    workPermit: [string, string];
    drivingLicence: [string, string];
    address: [string, string];
  };
  referee: { name: string; role: string; contact: string };
  onRequest: string;
  signature: string;
}

export const SECTION_TITLES: Record<CvLanguage, Record<SectionId, string>> = {
  en: { personal: 'Personal Details', summary: 'Summary', experience: 'Experience', education: 'Education', skills: 'Skills', projects: 'Projects', certifications: 'Certifications', languages: 'Languages', interests: 'Interests', references: 'References' },
  fr: { personal: 'Informations personnelles', summary: 'Profil', experience: 'Expérience professionnelle', education: 'Formation', skills: 'Compétences', projects: 'Projets', certifications: 'Certifications', languages: 'Langues', interests: "Centres d'intérêt", references: 'Références' },
  de: { personal: 'Persönliche Daten', summary: 'Profil', experience: 'Berufserfahrung', education: 'Ausbildung', skills: 'Kenntnisse', projects: 'Projekte', certifications: 'Zertifikate', languages: 'Sprachkenntnisse', interests: 'Interessen', references: 'Referenzen' },
  es: { personal: 'Datos personales', summary: 'Perfil', experience: 'Experiencia profesional', education: 'Formación académica', skills: 'Competencias', projects: 'Proyectos', certifications: 'Certificaciones', languages: 'Idiomas', interests: 'Intereses', references: 'Referencias' },
  it: { personal: 'Dati personali', summary: 'Profilo', experience: 'Esperienza professionale', education: 'Istruzione e formazione', skills: 'Competenze', projects: 'Progetti', certifications: 'Certificazioni', languages: 'Lingue', interests: 'Interessi', references: 'Referenze' },
  pt: { personal: 'Dados pessoais', summary: 'Perfil', experience: 'Experiência profissional', education: 'Formação académica', skills: 'Competências', projects: 'Projetos', certifications: 'Certificações', languages: 'Idiomas', interests: 'Interesses', references: 'Referências' },
  nl: { personal: 'Persoonlijke gegevens', summary: 'Profiel', experience: 'Werkervaring', education: 'Opleiding', skills: 'Vaardigheden', projects: 'Projecten', certifications: 'Certificaten', languages: 'Talen', interests: 'Interesses', references: 'Referenties' },
};

const MONTHS: Record<CvLanguage, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  de: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'],
  es: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
  it: ['gen.', 'feb.', 'mar.', 'apr.', 'mag.', 'giu.', 'lug.', 'ago.', 'set.', 'ott.', 'nov.', 'dic.'],
  pt: ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'],
  nl: ['jan.', 'feb.', 'mrt.', 'apr.', 'mei', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'],
};

const en: SampleContent = {
  name: 'Your Name',
  title: 'Software Engineer',
  city: 'City, Country',
  email: 'you@example.com',
  phone: '+00 000 000 000',
  linkedin: 'linkedin.com/in/your-profile',
  github: 'github.com/you',
  summary:
    'Software engineer with N years of experience building web products with TypeScript, React and Node.js. Replace this with two or three lines on what you do best and the role you are looking for.',
  jobs: [
    {
      role: 'Software Engineer',
      company: 'Company Name',
      city: 'City',
      from: [2023, 3],
      to: null,
      bullets: [
        'Shipped a feature used by X users; cut page load time by Y\\%.',
        'Designed REST APIs with Node.js and PostgreSQL.',
        'Set up CI/CD with GitHub Actions and Docker.',
      ],
    },
    {
      role: 'Software Engineering Intern',
      company: 'Company Name',
      city: 'City',
      from: [2022, 2],
      to: [2022, 8],
      bullets: ['One concrete result, with a number if you can.'],
    },
  ],
  projects: [{ name: 'Project name', desc: 'One line on what it does and for whom.', tech: 'React, Node.js' }],
  education: [{ degree: "Master's degree, Computer Science", school: 'University Name', city: 'City', from: [2020, 9], to: [2022, 6], detail: 'Thesis or relevant courses.' }],
  skills: [
    ['Languages', 'TypeScript, Python, SQL'],
    ['Frameworks', 'React, Node.js, FastAPI'],
    ['Tools', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['English', 'Native'],
    ['French', 'Fluent (C1)'],
  ],
  certifications: ['Certification name (2023)'],
  interests: 'Two or three interests that say something about you.',
  present: 'Present',
  months: MONTHS.en,
  personal: {
    dateOfBirth: ['Date of birth', 'DD/MM/YYYY'],
    nationality: ['Nationality', 'Your nationality'],
    maritalStatus: ['Marital status', 'Your status'],
    workPermit: ['Work permit', 'Your permit or visa type'],
    drivingLicence: ['Driving licence', 'Category B'],
    address: ['Address', 'Street, Postcode City'],
  },
  referee: { name: 'Referee Name', role: 'Title, Company', contact: '+00 000 000 000 \\textbullet{} referee@example.com' },
  onRequest: 'References available on request.',
  signature: 'Signature',
};

const fr: SampleContent = {
  ...en,
  name: 'Prénom Nom',
  title: 'Développeur Full-stack',
  city: 'Ville, Pays',
  email: 'vous@exemple.com',
  linkedin: 'linkedin.com/in/votre-profil',
  github: 'github.com/vous',
  summary:
    "Développeur full-stack avec N ans d'expérience sur React, TypeScript et Node.js. Remplacez ces lignes par ce que vous faites le mieux et le poste que vous visez.",
  jobs: [
    {
      ...en.jobs[0]!,
      role: 'Développeur Full-stack',
      company: 'Entreprise',
      city: 'Ville',
      bullets: [
        'Fonctionnalité livrée à X utilisateurs ; temps de chargement réduit de Y~\\%.',
        "Conception d'API REST avec Node.js et PostgreSQL.",
        'Mise en place de la CI/CD avec GitHub Actions et Docker.',
      ],
    },
    { ...en.jobs[1]!, role: 'Stage -- Développeur', company: 'Entreprise', city: 'Ville', bullets: ['Un résultat concret, chiffré si possible.'] },
  ],
  projects: [{ name: 'Nom du projet', desc: 'Une ligne : ce que fait le projet et pour qui.', tech: 'React, Node.js' }],
  education: [{ ...en.education[0]!, degree: 'Master Informatique', school: 'Université / École', city: 'Ville', detail: 'Mémoire ou cours pertinents.' }],
  skills: [
    ['Langages', 'TypeScript, Python, SQL'],
    ['Frameworks', 'React, Node.js, FastAPI'],
    ['Outils', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['Français', 'Langue maternelle'],
    ['Anglais', 'Courant (C1)'],
  ],
  certifications: ['Nom de la certification (2023)'],
  interests: "Deux ou trois centres d'intérêt qui disent quelque chose de vous.",
  present: "aujourd'hui",
  months: MONTHS.fr,
  personal: {
    dateOfBirth: ['Date de naissance', 'JJ/MM/AAAA'],
    nationality: ['Nationalité', 'Votre nationalité'],
    maritalStatus: ['Situation familiale', 'Votre situation'],
    workPermit: ['Autorisation de travail', 'Votre titre de séjour / permis'],
    drivingLicence: ['Permis de conduire', 'Permis B'],
    address: ['Adresse', 'Rue, Code postal Ville'],
  },
  referee: { name: 'Nom du référent', role: 'Poste, Entreprise', contact: '+00 000 000 000 \\textbullet{} referent@exemple.com' },
  onRequest: 'Références sur demande.',
  signature: 'Signature',
};

const de: SampleContent = {
  ...en,
  name: 'Vorname Nachname',
  title: 'Softwareentwickler',
  city: 'Stadt, Land',
  email: 'sie@beispiel.de',
  linkedin: 'linkedin.com/in/ihr-profil',
  github: 'github.com/sie',
  summary:
    'Softwareentwickler mit N Jahren Erfahrung in TypeScript, React und Node.js. Ersetzen Sie diese Zeilen durch Ihre Stärken und die Stelle, die Sie suchen.',
  jobs: [
    {
      ...en.jobs[0]!,
      role: 'Softwareentwickler',
      company: 'Unternehmen',
      city: 'Stadt',
      bullets: [
        'Funktion für X Nutzer ausgeliefert; Ladezeit um Y~\\% verkürzt.',
        'REST-APIs mit Node.js und PostgreSQL entworfen.',
        'CI/CD mit GitHub Actions und Docker aufgebaut.',
      ],
    },
    { ...en.jobs[1]!, role: 'Praktikum Softwareentwicklung', company: 'Unternehmen', city: 'Stadt', bullets: ['Ein konkretes Ergebnis, wenn möglich mit Zahl.'] },
  ],
  projects: [{ name: 'Projektname', desc: 'Eine Zeile: was es tut und für wen.', tech: 'React, Node.js' }],
  education: [{ ...en.education[0]!, degree: 'Master of Science, Informatik', school: 'Universität', city: 'Stadt', detail: 'Masterarbeit oder Schwerpunkte.' }],
  skills: [
    ['Programmiersprachen', 'TypeScript, Python, SQL'],
    ['Frameworks', 'React, Node.js, FastAPI'],
    ['Werkzeuge', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['Deutsch', 'Muttersprache'],
    ['Englisch', 'Verhandlungssicher (C1)'],
  ],
  certifications: ['Name des Zertifikats (2023)'],
  interests: 'Zwei oder drei Interessen, die etwas über Sie aussagen.',
  present: 'heute',
  months: MONTHS.de,
  personal: {
    dateOfBirth: ['Geburtsdatum', 'TT.MM.JJJJ in Geburtsort'],
    nationality: ['Staatsangehörigkeit', 'Ihre Staatsangehörigkeit'],
    maritalStatus: ['Familienstand', 'Ihr Familienstand'],
    workPermit: ['Arbeitserlaubnis', 'Ihre Bewilligung (z.\\,B. Ausweis B/C)'],
    drivingLicence: ['Führerschein', 'Klasse B'],
    address: ['Anschrift', 'Straße Nr., PLZ Ort'],
  },
  referee: { name: 'Name der Referenz', role: 'Position, Unternehmen', contact: '+00 000 000 000 \\textbullet{} referenz@beispiel.de' },
  onRequest: 'Referenzen auf Anfrage.',
  signature: 'Unterschrift',
};

const es: SampleContent = {
  ...en,
  name: 'Nombre Apellido',
  title: 'Ingeniero de Software',
  city: 'Ciudad, País',
  email: 'usted@ejemplo.com',
  linkedin: 'linkedin.com/in/su-perfil',
  github: 'github.com/usted',
  summary: 'Ingeniero de software con N años de experiencia en TypeScript, React y Node.js. Sustituya estas líneas por lo que mejor hace y el puesto que busca.',
  jobs: [
    { ...en.jobs[0]!, role: 'Ingeniero de Software', company: 'Empresa', city: 'Ciudad', bullets: ['Funcionalidad entregada a X usuarios; tiempo de carga reducido un Y~\\%.', 'Diseño de APIs REST con Node.js y PostgreSQL.', 'CI/CD con GitHub Actions y Docker.'] },
    { ...en.jobs[1]!, role: 'Prácticas -- Desarrollo de software', company: 'Empresa', city: 'Ciudad', bullets: ['Un resultado concreto, con cifras si es posible.'] },
  ],
  projects: [{ name: 'Nombre del proyecto', desc: 'Una línea: qué hace y para quién.', tech: 'React, Node.js' }],
  education: [{ ...en.education[0]!, degree: 'Máster en Ingeniería Informática', school: 'Universidad', city: 'Ciudad', detail: 'Trabajo de fin de máster o asignaturas relevantes.' }],
  skills: [
    ['Lenguajes', 'TypeScript, Python, SQL'],
    ['Frameworks', 'React, Node.js, FastAPI'],
    ['Herramientas', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['Español', 'Nativo'],
    ['Inglés', 'Avanzado (C1)'],
  ],
  certifications: ['Nombre de la certificación (2023)'],
  interests: 'Dos o tres intereses que digan algo de usted.',
  present: 'actualidad',
  months: MONTHS.es,
  personal: {
    dateOfBirth: ['Fecha de nacimiento', 'DD/MM/AAAA'],
    nationality: ['Nacionalidad', 'Su nacionalidad'],
    maritalStatus: ['Estado civil', 'Su estado civil'],
    workPermit: ['Permiso de trabajo', 'Su permiso'],
    drivingLicence: ['Carné de conducir', 'B'],
    address: ['Dirección', 'Calle, CP Ciudad'],
  },
  referee: { name: 'Nombre de la referencia', role: 'Cargo, Empresa', contact: '+00 000 000 000 \\textbullet{} referencia@ejemplo.com' },
  onRequest: 'Referencias disponibles a petición.',
  signature: 'Firma',
};

const it: SampleContent = {
  ...en,
  name: 'Nome Cognome',
  title: 'Ingegnere del Software',
  city: 'Città, Paese',
  email: 'lei@esempio.it',
  linkedin: 'linkedin.com/in/suo-profilo',
  github: 'github.com/lei',
  summary: 'Ingegnere del software con N anni di esperienza in TypeScript, React e Node.js. Sostituisca queste righe con i suoi punti di forza e il ruolo che cerca.',
  jobs: [
    { ...en.jobs[0]!, role: 'Ingegnere del Software', company: 'Azienda', city: 'Città', bullets: ['Funzionalità rilasciata a X utenti; tempo di caricamento ridotto del Y~\\%.', 'Progettazione di API REST con Node.js e PostgreSQL.', 'CI/CD con GitHub Actions e Docker.'] },
    { ...en.jobs[1]!, role: 'Tirocinio -- Sviluppo software', company: 'Azienda', city: 'Città', bullets: ['Un risultato concreto, con un numero se possibile.'] },
  ],
  projects: [{ name: 'Nome del progetto', desc: 'Una riga: cosa fa e per chi.', tech: 'React, Node.js' }],
  education: [{ ...en.education[0]!, degree: 'Laurea Magistrale in Informatica', school: 'Università', city: 'Città', detail: 'Tesi o corsi rilevanti.' }],
  skills: [
    ['Linguaggi', 'TypeScript, Python, SQL'],
    ['Framework', 'React, Node.js, FastAPI'],
    ['Strumenti', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['Italiano', 'Madrelingua'],
    ['Inglese', 'Avanzato (C1)'],
  ],
  certifications: ['Nome della certificazione (2023)'],
  interests: 'Due o tre interessi che dicano qualcosa di lei.',
  present: 'presente',
  months: MONTHS.it,
  personal: {
    dateOfBirth: ['Data di nascita', 'GG/MM/AAAA'],
    nationality: ['Nazionalità', 'La sua nazionalità'],
    maritalStatus: ['Stato civile', 'Il suo stato civile'],
    workPermit: ['Permesso di lavoro', 'Il suo permesso'],
    drivingLicence: ['Patente di guida', 'B'],
    address: ['Indirizzo', 'Via, CAP Città'],
  },
  referee: { name: 'Nome della referenza', role: 'Ruolo, Azienda', contact: '+00 000 000 000 \\textbullet{} referenza@esempio.it' },
  onRequest: 'Referenze disponibili su richiesta.',
  signature: 'Firma',
};

const pt: SampleContent = {
  ...en,
  name: 'Nome Apelido',
  title: 'Engenheiro de Software',
  city: 'Cidade, País',
  email: 'voce@exemplo.com',
  linkedin: 'linkedin.com/in/seu-perfil',
  github: 'github.com/voce',
  summary: 'Engenheiro de software com N anos de experiência em TypeScript, React e Node.js. Substitua estas linhas pelo que faz melhor e pela função que procura.',
  jobs: [
    { ...en.jobs[0]!, role: 'Engenheiro de Software', company: 'Empresa', city: 'Cidade', bullets: ['Funcionalidade entregue a X utilizadores; tempo de carregamento reduzido em Y~\\%.', 'APIs REST com Node.js e PostgreSQL.', 'CI/CD com GitHub Actions e Docker.'] },
    { ...en.jobs[1]!, role: 'Estágio -- Desenvolvimento de software', company: 'Empresa', city: 'Cidade', bullets: ['Um resultado concreto, com números se possível.'] },
  ],
  projects: [{ name: 'Nome do projeto', desc: 'Uma linha: o que faz e para quem.', tech: 'React, Node.js' }],
  education: [{ ...en.education[0]!, degree: 'Mestrado em Engenharia Informática', school: 'Universidade', city: 'Cidade', detail: 'Dissertação ou unidades curriculares relevantes.' }],
  skills: [
    ['Linguagens', 'TypeScript, Python, SQL'],
    ['Frameworks', 'React, Node.js, FastAPI'],
    ['Ferramentas', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['Português', 'Nativo'],
    ['Inglês', 'Avançado (C1)'],
  ],
  certifications: ['Nome da certificação (2023)'],
  interests: 'Dois ou três interesses que digam algo sobre si.',
  present: 'presente',
  months: MONTHS.pt,
  personal: {
    dateOfBirth: ['Data de nascimento', 'DD/MM/AAAA'],
    nationality: ['Nacionalidade', 'A sua nacionalidade'],
    maritalStatus: ['Estado civil', 'O seu estado civil'],
    workPermit: ['Autorização de trabalho', 'A sua autorização'],
    drivingLicence: ['Carta de condução', 'B'],
    address: ['Morada', 'Rua, Código postal Cidade'],
  },
  referee: { name: 'Nome da referência', role: 'Cargo, Empresa', contact: '+00 000 000 000 \\textbullet{} referencia@exemplo.com' },
  onRequest: 'Referências disponíveis mediante pedido.',
  signature: 'Assinatura',
};

const nl: SampleContent = {
  ...en,
  name: 'Voornaam Achternaam',
  title: 'Software Engineer',
  city: 'Stad, Land',
  email: 'u@voorbeeld.nl',
  linkedin: 'linkedin.com/in/uw-profiel',
  github: 'github.com/u',
  summary: 'Software engineer met N jaar ervaring in TypeScript, React en Node.js. Vervang deze regels door waar u het sterkst in bent en de functie die u zoekt.',
  jobs: [
    { ...en.jobs[0]!, role: 'Software Engineer', company: 'Bedrijf', city: 'Stad', bullets: ['Functie opgeleverd voor X gebruikers; laadtijd met Y~\\% verkort.', 'REST-API\'s ontworpen met Node.js en PostgreSQL.', 'CI/CD opgezet met GitHub Actions en Docker.'] },
    { ...en.jobs[1]!, role: 'Stage softwareontwikkeling', company: 'Bedrijf', city: 'Stad', bullets: ['Eén concreet resultaat, met een getal als het kan.'] },
  ],
  projects: [{ name: 'Projectnaam', desc: 'Eén regel: wat het doet en voor wie.', tech: 'React, Node.js' }],
  education: [{ ...en.education[0]!, degree: 'MSc Informatica', school: 'Universiteit', city: 'Stad', detail: 'Scriptie of relevante vakken.' }],
  skills: [
    ['Talen', 'TypeScript, Python, SQL'],
    ['Frameworks', 'React, Node.js, FastAPI'],
    ['Tools', 'Git, Docker, Linux, CI/CD'],
  ],
  languages: [
    ['Nederlands', 'Moedertaal'],
    ['Engels', 'Vloeiend (C1)'],
  ],
  certifications: ['Naam van het certificaat (2023)'],
  interests: 'Twee of drie interesses die iets over u zeggen.',
  present: 'heden',
  months: MONTHS.nl,
  personal: {
    dateOfBirth: ['Geboortedatum', 'DD-MM-JJJJ'],
    nationality: ['Nationaliteit', 'Uw nationaliteit'],
    maritalStatus: ['Burgerlijke staat', 'Uw burgerlijke staat'],
    workPermit: ['Werkvergunning', 'Uw vergunning'],
    drivingLicence: ['Rijbewijs', 'B'],
    address: ['Adres', 'Straat, Postcode Stad'],
  },
  referee: { name: 'Naam referentie', role: 'Functie, Bedrijf', contact: '+00 000 000 000 \\textbullet{} referentie@voorbeeld.nl' },
  onRequest: 'Referenties op aanvraag.',
  signature: 'Handtekening',
};

export const SAMPLES: Record<CvLanguage, SampleContent> = { en, fr, de, es, it, pt, nl };
