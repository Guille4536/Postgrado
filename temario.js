/* Temario UCV – Cursos de Postgrado Clínicos (prueba de conocimientos)
   Estructura: Área → Grupo (sistema / disciplina) → Temas.
   Cada tema: "Título" o ["Título", "Detalle tal como aparece en la guía"].
   kind define las preguntas guía de recuerdo activo: basica | clinica | prevent | vacuna */

const PROMPTS = {
  basica: [
    "¿Cuál es el mecanismo / proceso, paso a paso?",
    "¿Cómo se regula? (activadores, inhibidores, retroalimentación)",
    "¿Cuáles son los valores o parámetros normales clave?",
    "¿Qué ocurre cuando falla? Alteración y consecuencias clínicas",
    "¿Qué fármacos, hormonas o factores lo modifican?",
    "Dibuja el esquema de memoria y rotula todo",
    "Explícalo como si se lo contaras a un estudiante de 1.er año"
  ],
  clinica: [
    "Definición y epidemiología",
    "Etiología y factores de riesgo",
    "Fisiopatología (¿por qué ocurre?)",
    "Cuadro clínico: síntomas y signos clave",
    "Diagnóstico: criterios, laboratorio, imágenes",
    "Tratamiento: primera línea, dosis clave, indicación quirúrgica",
    "Complicaciones y pronóstico",
    "Diagnóstico diferencial",
    "Prevención / cuándo referir o actuar de urgencia"
  ],
  prevent: [
    "Definición y concepto con tus palabras",
    "¿Cómo se calcula o mide? (fórmula)",
    "Un ejemplo numérico o caso práctico",
    "Niveles de prevención aplicables",
    "Medidas de control / programa asociado"
  ],
  vacuna: [
    "Composición y tipo (viva, inactivada, toxoide…)",
    "Dosis, vía y sitio de aplicación",
    "Esquema: edades y refuerzos",
    "Indicaciones",
    "Contraindicaciones",
    "Complicaciones / reacciones adversas",
    "Efectividad y técnica de aplicación"
  ]
};

const TEMARIO = [
  /* ───────────────────────── CIENCIAS BÁSICAS ───────────────────────── */
  { id: "basicas", name: "Ciencias Básicas", icon: "🧬", color: "#8b5cf6", kind: "basica", groups: [
    { name: "Bioquímica", topics: [
      "Proteínas: función biológica, enzimas y cinética",
      "Lípidos y lipoproteínas. Metabolismo",
      "Carbohidratos. Metabolismo",
      "Ácidos nucleicos y síntesis de proteínas"
    ]},
    { name: "Fisiología", topics: [
      "Función celular. Hormonas. Propiedades fisiológicas y funcionales generales",
      "Integración neuro-endocrina",
      "Regulación de la secreción hormonal de glándulas independientes de la hipófisis",
      "Regulación del metabolismo de carbohidratos, lípidos y proteínas",
      "El riñón: filtración, concentración y dilución",
      "Intercambio de gases a nivel pulmonar. Transporte en la sangre",
      "Digestión. Secreciones digestivas. Absorción intestinal",
      "Sistema circulatorio: ciclo cardíaco, gasto cardíaco, autorregulación, contractilidad, circulación coronaria",
      "Esquema básico del sistema nervioso",
      "Mecanismos neurales de la motricidad y de la sensibilidad"
    ]},
    { name: "Inmunología", topics: [
      "Regulación de la respuesta inmunológica",
      "Respuesta inmunológica celular",
      "Respuesta inmunológica humoral",
      "Sistema HLA. Inmunogenética"
    ]},
    { name: "Fisiopatología · Reacciones generales", topics: [
      "Inflamación",
      "Hipertermia y fiebre",
      "Procesos neoplásicos"
    ]},
    { name: "Fisiopatología · Sangre y órganos hemopoyéticos", topics: [
      "Anemias. Poliglobulias. Clasificación fisiopatológica",
      "Fisiopatología de los leucocitos. Reacciones leucemoides. Leucemias",
      "Fisiopatología de la coagulación. Hemorragias y trombosis. Defectos hereditarios y adquiridos"
    ]},
    { name: "Fisiopatología · Metabolismo", topics: [
      "Alteraciones congénitas y adquiridas del metabolismo de las proteínas",
      "Alteraciones en la secreción de insulina y glucagón. Diabetes tipo I y II. Hiperinsulinismo",
      "Alteraciones de las lipoproteínas del plasma",
      "Malnutrición: subnutrición y obesidad"
    ]},
    { name: "Fisiopatología · Sistemas", topics: [
      ["Sistema digestivo", "Hipersecreción e hiposecreción gástrica. Gastritis. Úlceras. Pancreatitis crónica y aguda. Ictericia. Papel de drogas y alcohol en la génesis de las hepatopatías. Fibrosis y cirrosis. Síndrome de hipertensión portal. Síndrome hepato-renal. Insuficiencia hepática. Diarreas. Malabsorción intestinal. Colon irritable. Colitis ulcerativa y granulomatosa. Factores autoinmunes en enfermedades del sistema digestivo."],
      ["Sistema endocrino", "Hiper e hipofunción hipofisiaria, tiroidea, paratiroidea, suprarrenal. Alteraciones gonadales."],
      ["Sistema circulatorio", "Sobrecargas de presión y volumen. Arritmias. Insuficiencia cardíaca. Cortocircuitos: cianosis cardiovascular. Cardiopatía isquémica. Fisiopatología de la hipertensión arterial y del shock."],
      ["Sistema respiratorio", "Fisiopatología de la ventilación pulmonar y de la relación ventilación/perfusión. Insuficiencia respiratoria. Hipoxia e hipercapnia. Alteraciones del parénquima pulmonar. Procesos congestivos y neumónicos. Fisiopatología de sus manifestaciones."],
      ["Sistema renal y equilibrio hidroelectrolítico", "Alteraciones de la función glomerular y de la función tubular. Características fisiopatológicas fundamentales de los síndromes nefrítico, nefrótico, pielonefrítico. Fisiopatología del edema y de las alteraciones del equilibrio ácido-básico. Mecanismos de compensación renal y respiratoria."],
      ["Sistema nervioso", "Trastornos de la sensibilidad. Fisiopatología del dolor. Fisiopatología de los sistemas motores. Síndrome piramidal. Trastornos del sistema extrapiramidal. Síndromes parkinsonianos y síndrome cerebeloso."]
    ]},
    { name: "Farmacología", topics: [
      "Principios generales: rutas de administración, absorción, distribución, eliminación, metabolismo de las drogas",
      "Farmacología de la neurotransmisión química: neurotransmisión colinérgica, noradrenérgica y dopaminérgica",
      "Vasodilatadores arteriolares y venosos. Antihipertensivos. Agentes inotrópicos positivos. Antianginosos. Drogas antiarrítmicas. Diuréticos. Agentes uricosúricos",
      "Sistema endocrino: insulina, hipoglicemiantes orales, estrógenos y antiestrógenos, hormona tiroidea, drogas antitiroideas"
    ]},
    { name: "Microbiología", topics: [
      "Bacterias, virus, rickettsias, chlamydias, hongos y micoplasmas: características biológicas generales, morfología, metabolismo, clasificación, patogenicidad",
      "Antibióticos: clasificación, mecanismos generales de acción. Resistencia a los antibióticos, mecanismos de la resistencia bacteriana",
      "Desinfección y esterilización: procedimientos más frecuentes, agentes y mecanismos",
      "Drogas antimicrobianas de elección. Consideración de acuerdo al germen y sitio de infección"
    ]},
    { name: "Anatomía Patológica", topics: [
      "Lesión y muerte celular. Necrosis",
      "Morfología de la célula lesionada y de la célula muerta. Correlación anatomo-fisiológica",
      "Fisiopatología de las principales expresiones morfológicas de la lesión celular",
      "Etiología de la lesión y la muerte celular. Clasificación de la necrosis",
      "Inflamación, reparación y regeneración",
      "Daño tisular por mecanismos inmunológicos",
      "Estasis, congestión pasiva y activa, trombo, émbolo, infarto, coágulo",
      "Tumores benignos y malignos: características generales y diferencias",
      "La célula tumoral: características biológicas fundamentales, crecimiento",
      "La metástasis: definición, significado, mecanismos generales"
    ]}
  ]},

  /* ───────────────────────── MEDICINA PREVENTIVA Y SOCIAL ───────────────────────── */
  { id: "preventiva", name: "Medicina Preventiva y Social", icon: "🩺", color: "#14b8a6", kind: "prevent", groups: [
    { name: "Epidemiología", topics: [
      "Conceptos de contacto, portador, fuentes de infección, vía de transmisión y susceptibles",
      "Epidemia y endemia. Definición",
      "Incidencia y prevalencia. Definición",
      "Métodos de control a nivel de los distintos eslabones de la cadena epidemiológica",
      "Enfermedades transmitidas por el aire, por vectores, por agua y alimentos",
      "Características de las principales intoxicaciones alimenticias",
      "Concepto ecológico de la enfermedad"
    ]},
    { name: "Salud Pública y prevención", topics: [
      "Fundamentos de la Salud Pública",
      "Medidas de prevención (niveles de Leavell y Clark)",
      "Las tres grandes líneas de acción de la Organización Sanitaria Nacional",
      "Programas para reducir la mortalidad infantil y materna",
      "Prevención en cáncer de cuello uterino, mama, pulmón y próstata",
      "Niveles de atención a la salud. Clasificación de los establecimientos asistenciales"
    ]},
    { name: "Inmunizaciones y control", topics: [
      "Inmunización antipoliomielítica (tipos de vacunas, dosis)",
      "Esquemas de inmunizaciones según grupos y edades",
      "Medidas de prevención del tétanos y de la rabia en mordeduras leves y graves"
    ]},
    { name: "Bioestadística", topics: [
      "Medidas de tendencia central y de dispersión",
      "Probabilidades y frecuencias relativas (tasas)",
      "Pruebas estadísticas para comparación de grupos (promedios y porcentajes)"
    ]}
  ]},

  /* ───────────────────────── CIRUGÍA GENERAL ───────────────────────── */
  { id: "cirugia", name: "Cirugía General", icon: "🔪", color: "#ef4444", kind: "clinica", groups: [
    { name: "Piel, heridas e infecciones", topics: [
      "Furúnculo, definición",
      "Factores de cicatrización de las heridas",
      "Complicaciones más frecuentes en el post-operatorio",
      "Evisceración",
      "Tumores de la piel de la cara",
      "Infecciones en cirugía",
      "Indicación de antibioticoterapia profiláctica"
    ]},
    { name: "Cuello, tiroides y mama", topics: [
      "Masas laterales del cuello",
      "Tiroides: patología benigna y maligna, diagnóstico y tratamiento",
      "Cáncer de mama: pesquisa. Diagnóstico"
    ]},
    { name: "Tórax", topics: [
      "Traumatismos torácicos. Fractura costal y esternal",
      "Hemotórax y neumotórax",
      "Derrames pleurales",
      "Taponamiento pericárdico, diagnóstico y tratamiento"
    ]},
    { name: "Esófago y estómago", topics: [
      "Várices esofágicas, tratamiento",
      "Esofagitis cáustica",
      "Hernia hiatal",
      "Úlcera duodenal y gástrica",
      "Hemorragias digestivas superiores, diagnóstico y tratamiento",
      "Cáncer gástrico: epidemiología, clasificación clínica, radiológica y anatomopatológica"
    ]},
    { name: "Hígado, vías biliares y páncreas", topics: [
      "Absceso hepático amibiano",
      "Diagnóstico y tratamiento de la pancreatitis aguda",
      "Ictericia obstructiva: diagnóstico, clasificación y tratamiento",
      "Litiasis biliar. Colangitis"
    ]},
    { name: "Intestino, colon, recto y ano", topics: [
      "Obstrucción intestinal. Diverticulosis, poliposis y cáncer del colon",
      "Cáncer del recto, diagnóstico y clasificación",
      "Hemorroides, diagnóstico y tratamiento",
      "Patología benigna y maligna del conducto anal",
      "Hernias externas, clasificación"
    ]},
    { name: "Trauma abdominal", topics: [
      "Traumatismos abdominales cerrados y heridas abdominales por arma blanca. Evaluación del abdomen en el politraumatizado"
    ]},
    { name: "Vascular periférico", topics: [
      "Várices de los miembros inferiores",
      "Trombosis venosa profunda de los miembros inferiores",
      "Embolias agudas periféricas",
      "Heridas vasculares"
    ]},
    { name: "Urología", topics: [
      "Hipertrofia prostática",
      "Varicocele. Hidrocele",
      "Infección urinaria en el varón",
      "Incontinencia urinaria de esfuerzo, diagnóstico y tratamiento"
    ]},
    { name: "Ginecología quirúrgica", topics: [
      "Cáncer de cuello uterino, lesiones pre-cancerosas, clasificación"
    ]},
    { name: "Traumatología y ortopedia", topics: [
      "Fracturas, diagnóstico y clasificación",
      "Tratamiento de emergencia de las fracturas de huesos largos",
      "Esguince articular, etiopatogenia, diagnóstico",
      "Lumbalgia aguda, etiopatogenia, tratamiento",
      "Heridas de nervios periféricos, diagnóstico y tratamiento"
    ]},
    { name: "Neurocirugía", topics: [
      "Traumatismo cráneo encefálico, diagnóstico y clasificación"
    ]}
  ]},

  /* ───────────────────────── MEDICINA INTERNA ───────────────────────── */
  { id: "interna", name: "Medicina Interna", icon: "🫀", color: "#3b82f6", kind: "clinica", groups: [
    { name: "Infectología", topics: [
      "Parasitosis intestinales",
      "Enfermedades granulomatosas",
      "Micosis: superficiales y profundas",
      "Lepra. TBC",
      "Enfermedades de transmisión sexual",
      "Infecciones del sistema nervioso central: meningitis y encefalitis",
      "Infecciones de tejidos blandos: erisipela, celulitis",
      "SIDA"
    ]},
    { name: "Hematología", topics: [
      "Síndrome adenomegálico",
      "Anemias. Trastornos hemorrágicos y trombóticos",
      "Esplenomegalia"
    ]},
    { name: "Endocrinología y metabolismo", topics: [
      "Hiperlipidemias",
      "Diabetes tipo I y tipo II. Cetoacidosis diabética y coma hiperosmolar",
      "Hipertiroidismo. Hipotiroidismo. Bocio",
      "Hipoparatiroidismo",
      "Enfermedades de la glándula suprarrenal",
      "Hipo e hiperfunción hipofisiaria"
    ]},
    { name: "Aparato digestivo y hepático", topics: [
      "Hemorragia digestiva superior e inferior",
      "Hepatitis. Cirrosis hepática. Hipertensión portal. Insuficiencia hepática"
    ]},
    { name: "Cardiovascular", topics: [
      "Enfermedad aterosclerótica. Cardiopatía isquémica",
      "Valvulopatías. Endocarditis infecciosa",
      "Miocardiopatías. Enfermedad de Chagas",
      "Hipertensión arterial. Hipotensión arterial",
      "Edema. Derrame pericárdico",
      "Arritmias (supraventricular y ventricular)",
      "Embolia pulmonar",
      "Trombosis venosa profunda"
    ]},
    { name: "Respiratorio", topics: [
      "Enfermedad broncopulmonar obstructiva crónica. Fibrosis pulmonar. Derrame pleural. Neumonías (adquiridas en la comunidad y nosocomiales). Insuficiencia respiratoria"
    ]},
    { name: "Renal e hidroelectrolítico", topics: [
      "Trastornos hidroelectrolíticos y del equilibrio ácido básico",
      "Glomerulonefritis. Síndrome nefrótico. Infección urinaria. Litiasis renal"
    ]},
    { name: "Neurología", topics: [
      "Accidentes cerebrovasculares: isquémico y hemorrágico. Demencia. Movimientos involuntarios. Síndrome cerebeloso. Estudio del líquido cefalorraquídeo"
    ]},
    { name: "Reumatología, alergia e inmunología", topics: [
      "Enfermedades frecuentes de consulta reumatológica",
      "Enfermedades alérgicas",
      "Enfermedades autoinmunes"
    ]},
    { name: "Oncología, geriatría y otros", topics: [
      "Quemaduras",
      "Tumores benignos y malignos",
      "Patología médica del anciano",
      "Patología médica del adolescente"
    ]}
  ]},

  /* ───────────────────────── OBSTETRICIA Y GINECOLOGÍA ───────────────────────── */
  { id: "obgin", name: "Obstetricia y Ginecología", icon: "🤰", color: "#ec4899", kind: "clinica", groups: [
    { name: "Fisiología reproductiva y embriología", topics: [
      "Gametogénesis. Fertilización",
      "Embriogénesis y etapas del desarrollo del feto",
      "Hormonas proteicas y esteroideas de origen placentario",
      "Líquido amniótico",
      "Ciclo menstrual"
    ]},
    { name: "Embarazo normal y control prenatal", topics: [
      "Modificaciones del organismo materno durante la gestación",
      "Diagnóstico del embarazo",
      "Atención pre-natal",
      "Embarazo de alto riesgo",
      "Embarazo múltiple",
      "Evaluación del feto in útero",
      "Embarazo cronológicamente prolongado"
    ]},
    { name: "Parto, alumbramiento y puerperio", topics: [
      "Fisiología de las contracciones uterinas",
      "Período placentario",
      "Patología del alumbramiento",
      "Parto pretérmino",
      "Inducción del parto",
      "Parto instrumental",
      "Cesárea: indicaciones y complicaciones",
      "Sufrimiento fetal"
    ]},
    { name: "Hemorragias del embarazo", topics: [
      "Aborto",
      "Embarazo ectópico",
      "Enfermedades del trofoblasto",
      "Placenta previa",
      "Desprendimiento prematuro de la placenta normoinserta",
      "Rotura seno marginal",
      "Rotura uterina"
    ]},
    { name: "Enfermedades que complican el embarazo", topics: [
      "Estados hipertensivos del embarazo",
      "Isoinmunización al factor Rh e incompatibilidad ABO",
      "Anemia del embarazo",
      "Diabetes y embarazo",
      "Cardiopatías y embarazo",
      "Infección urinaria en la gestante",
      "Infecciones virales que complican el embarazo",
      "Enfermedades de transmisión sexual",
      "Sepsis en obstetricia y ginecología",
      "Iatrogenia: efectos adversos en el feto causado por Rx y drogas"
    ]},
    { name: "Ginecología", topics: [
      "Amenorrea",
      "Leucorreas",
      "Endometriosis",
      "Malformaciones congénitas del aparato genital femenino",
      "Tumores benignos del aparato genital",
      "Cáncer del ovario",
      "Cáncer del cuello uterino",
      "Cáncer del endometrio"
    ]},
    { name: "Anticoncepción y climaterio", topics: [
      "Anticoncepción: hormonas, dispositivo intrauterino (DIU), quirúrgicos",
      "Menopausia y climaterio"
    ]}
  ]},

  /* ───────────────────────── PEDIATRÍA Y PUERICULTURA ───────────────────────── */
  { id: "pediatria", name: "Pediatría y Puericultura", icon: "👶", color: "#f59e0b", kind: "clinica", groups: [
    { name: "Puericultura", kind: "prevent", topics: [
      "Crecimiento y desarrollo",
      "Desarrollo psico-motor",
      "Consulta de puericultura. Guías anticipatorias: recién nacido, lactante, pre-escolar, escolar, adolescente, púber",
      "Alimentación del niño normal: requerimiento energético, diferencias niño-adulto, principios inmediatos en una dieta normal"
    ]},
    { name: "Lactancia", kind: "basica", topics: [
      "Lactancia materna: importancia, ventajas, fisiología de la secreción láctea",
      "Composición de la leche materna, cuantitativa y cualitativa. Características inmunológicas. Calostro",
      "Técnicas de amamantamiento. Contraindicaciones. Aspectos psico-emocionales",
      "Fisiología de la lactancia: mecanismos hormonales para la producción y emisión de leche. Hipogalactia",
      "Lactancia mixta, complementaria y suplementaria. Ablactación",
      "Lactancia artificial: composición de la leche de vaca, diferencias con la leche materna, consecuencias fisiológicas. Leches hipoproteicas. Fórmulas. Usos. Diluciones"
    ]},
    { name: "Inmunizaciones y vacunas", kind: "vacuna", topics: [
      ["Inmunidad activa y pasiva", "Diferentes tipos de inmunizaciones. Esquema general de inmunizaciones. Contraindicaciones generales."],
      "Vacuna Triple (Difteria-Tétanos-Tosferina)",
      "Vacuna Doble (Difteria-Tétanos)",
      "Toxoide Tetánico",
      "Vacuna Antipoliomelítica",
      "Vacuna contra Sarampión-Parotiditis-Rubeola",
      "Vacuna Antituberculosa (B.C.G.)",
      "Vacuna Antirrábica",
      "Vacuna contra Haemophylus influenzae tipo B",
      "Vacuna contra Hepatitis A y B",
      "Vacuna contra Varicela",
      "Inmunizaciones pasivas: inmunoglobulinas, tipos e indicaciones"
    ]},
    { name: "Semiología pediátrica y síndromes", topics: [
      "Métodos de exploración semiológica en el niño",
      "Síndromes cutáneos",
      "Síndrome febril",
      "Síndrome diarreico",
      "Síndrome de deshidratación",
      "Síndrome de dificultad respiratoria",
      "Síndrome de desnutrición",
      "Síndrome convulsivo",
      "Síndrome meníngeo",
      "Síndrome ictérico",
      "Síndrome hepato-esplénico"
    ]},
    { name: "Neonatología", topics: [
      "Enfermedad hemorrágica del recién nacido",
      "Sepsis del recién nacido",
      "Asfixia neonatal",
      "Prematuridad",
      "Ictericia del recién nacido"
    ]},
    { name: "Infectología pediátrica", topics: [
      "Meningitis",
      "Sarampión",
      "Tosferina",
      "Tétanos",
      "Poliomielitis",
      "Hepatitis",
      "Amibiasis",
      "Parasitosis intestinal",
      "Antibioticoterapia"
    ]},
    { name: "Digestivo, nutrición y líquidos", topics: [
      "Gastroenteritis",
      "Desnutrición",
      "Fluidoterapia (oral y parenteral)"
    ]},
    { name: "Respiratorio, cardiovascular y reumatología pediátrica", topics: [
      "Afecciones respiratorias altas y bajas",
      "Cardiopatías congénitas",
      "Insuficiencia cardíaca",
      "Fiebre reumática"
    ]},
    { name: "Renal, endocrino, hematología y toxicología", topics: [
      "Glomerulonefritis",
      "Síndrome nefrótico",
      "Infección urinaria",
      "Diabetes en el niño",
      "Anemias",
      "Intoxicaciones"
    ]},
    { name: "Cirugía pediátrica", topics: [
      "Hernias (diafragmáticas, inguinales, etc.)",
      "Hidrocele",
      "Criptorquidia",
      "Hipospadias",
      "Fimosis",
      "Reflujo gastro-esofágico. Estenosis pilórica",
      "Atresia esofágica",
      "Invaginación intestinal",
      "Obstrucción por áscaris",
      "Anomalías ano-rectales. Megacolon",
      "Abdomen agudo",
      "Apendicitis aguda. Peritonitis",
      "Quemaduras"
    ]}
  ]}
];
