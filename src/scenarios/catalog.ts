import type { Prisma } from "../generated/prisma/client.js";
import { configurationSchema } from "./configuration.js";

interface Definition {
  key: string; title: string; category: "WORK" | "ACADEMIC" | "DAILY";
  role: string; initiator: "USER" | "ASSISTANT"; objective: string;
  field: string; label: string; defaultValue: string; opening: string; prompts: string[];
}

const definitions: Definition[] = [
  {
    key: "job-interview", title: "Entrevista de trabajo", category: "WORK", role: "Reclutador", initiator: "ASSISTANT",
    objective: "Practicar la presentación personal, explicar experiencia y responder con ejemplos.",
    field: "position", label: "Puesto al que aspiras", defaultValue: "Puesto inicial en una empresa ficticia",
    opening: "Hola, gracias por participar en esta entrevista de práctica. ¿Cómo te presentarías para este puesto?",
    prompts: ["¿Qué te interesa de este puesto?", "¿Qué proyecto o actividad refleja tu experiencia?", "¿Cuál fue tu aportación en ese proyecto?", "¿Qué resultado obtuvieron?", "¿Cómo abordarías un desacuerdo en el equipo?", "¿Qué te gustaría preguntar sobre el puesto?"],
  },
  {
    key: "upset-customer", title: "Atención a cliente molesto", category: "WORK", role: "Cliente", initiator: "ASSISTANT",
    objective: "Comprender una inconformidad y explorar soluciones respetuosas.",
    field: "service", label: "Servicio o producto", defaultValue: "Pedido ficticio con retraso",
    opening: "Mi pedido no llegó en la fecha acordada. ¿Qué opciones me puedes ofrecer?",
    prompts: ["¿Qué información necesitas para revisar mi caso?", "¿Cómo me explicarías lo que ocurrió?", "¿Qué solución puedes proponer?", "¿Qué alternativa tengo si esa solución no funciona?", "¿Cómo podemos confirmar el acuerdo?", "¿Cómo darías seguimiento a mi solicitud?"],
  },
  {
    key: "supervisor-conversation", title: "Hablar con un supervisor", category: "WORK", role: "Supervisor", initiator: "USER",
    objective: "Explicar una solicitud o dificultad laboral y acordar próximos pasos.",
    field: "reason", label: "Motivo de la conversación", defaultValue: "Solicitar orientación sobre prioridades",
    opening: "Tu supervisor está disponible. Explica el motivo de tu conversación.",
    prompts: ["¿Qué necesitas resolver?", "¿Qué tareas están involucradas?", "¿Qué has intentado hasta ahora?", "¿Qué alternativa propones?", "¿Qué apoyo necesitas de mí?", "¿Cuál sería el siguiente paso?"],
  },
  {
    key: "teacher-help", title: "Solicitar ayuda a un profesor", category: "ACADEMIC", role: "Profesor", initiator: "USER",
    objective: "Explicar una duda y pedir orientación de manera concreta.",
    field: "topic", label: "Materia o tema", defaultValue: "Actividad escolar ficticia",
    opening: "El profesor te escucha. Explica tu duda para comenzar.",
    prompts: ["¿Qué parte de la actividad te genera dudas?", "¿Cómo interpretaste la instrucción?", "¿Qué intentaste para resolverla?", "¿Puedes darme un ejemplo?", "¿Qué parte quisieras revisar primero?", "¿Cómo continuarías después de esta orientación?"],
  },
  {
    key: "project-defense", title: "Defender una idea o proyecto", category: "ACADEMIC", role: "Evaluador", initiator: "ASSISTANT",
    objective: "Presentar una propuesta y atender preguntas sobre sus decisiones.",
    field: "topic", label: "Tema del proyecto", defaultValue: "Propuesta escolar ficticia",
    opening: "Gracias por presentar tu proyecto. ¿Qué problema busca resolver?",
    prompts: ["¿A quién beneficia tu propuesta?", "¿Qué alternativa consideraste?", "¿Por qué elegiste ese enfoque?", "¿Cómo comprobarías que funciona?", "¿Qué limitación identificas?", "¿Cuál sería tu siguiente mejora?"],
  },
  {
    key: "team-problem", title: "Resolver un problema en equipo", category: "ACADEMIC", role: "Compañero de equipo", initiator: "ASSISTANT",
    objective: "Explorar un desacuerdo y negociar responsabilidades en un equipo.",
    field: "problem", label: "Problema del equipo", defaultValue: "Distribución desigual de tareas ficticias",
    opening: "Me preocupa cómo repartimos las tareas del proyecto. ¿Cómo lo ves tú?",
    prompts: ["¿Qué dificultad identificas?", "¿Qué necesitas para continuar?", "¿Qué cambio propones en las tareas?", "¿Cómo podemos considerar a los demás?", "¿Qué acuerdo podríamos probar?", "¿Cómo revisaremos si el acuerdo funciona?"],
  },
  {
    key: "start-conversation", title: "Iniciar una conversación", category: "DAILY", role: "Persona desconocida", initiator: "USER",
    objective: "Abrir y sostener una conversación cotidiana respetando los límites de ambas personas.",
    field: "setting", label: "Lugar o contexto", defaultValue: "Encuentro en una actividad comunitaria ficticia",
    opening: "Coincides con otra persona en una actividad. Puedes iniciar la conversación.",
    prompts: ["¿Qué te llamó la atención de esta actividad?", "¿Qué disfrutas hacer en tu tiempo libre?", "¿Cómo conociste este lugar?", "¿Qué otra actividad te gustaría conocer?", "¿Qué quisieras preguntar sobre este encuentro?", "¿Cómo te gustaría despedirte?"],
  },
  {
    key: "misunderstanding", title: "Resolver un malentendido", category: "DAILY", role: "Amigo o conocido", initiator: "ASSISTANT",
    objective: "Aclarar hechos, escuchar perspectivas y explorar un acuerdo.",
    field: "situation", label: "Situación", defaultValue: "Confusión sobre un encuentro ficticio",
    opening: "Creo que entendimos algo distinto sobre lo que acordamos. ¿Podemos aclararlo?",
    prompts: ["¿Qué entendiste del acuerdo?", "¿Qué crees que generó la confusión?", "¿Cómo podríamos explicar ambas perspectivas?", "¿Qué necesitas aclarar conmigo?", "¿Qué acuerdo nos serviría ahora?", "¿Cómo evitaríamos una confusión parecida?"],
  },
  {
    key: "different-opinion", title: "Expresar una opinión diferente", category: "DAILY", role: "Amigo o conocido", initiator: "ASSISTANT",
    objective: "Explicar una postura y explorar diferencias de manera respetuosa.",
    field: "topic", label: "Tema de la conversación", defaultValue: "Preferencia sobre una actividad ficticia",
    opening: "Yo elegiría una opción distinta para nuestra actividad. ¿Qué opinas tú?",
    prompts: ["¿Qué opción prefieres?", "¿Qué razón te lleva a elegirla?", "¿Qué parte de mi propuesta considerarías?", "¿Qué diferencia te interesa aclarar?", "¿Qué alternativa intermedia propondrías?", "¿Cómo podríamos cerrar esta conversación respetando ambas opiniones?"],
  },
];

export const catalog = definitions.map((item) => {
  const fields = [{ key: item.field, label: item.label, defaultValue: item.defaultValue }];
  if (item.key === "job-interview") fields.push({ key: "experience", label: "Experiencia o área de interés", defaultValue: "Experiencia escolar ficticia" });
  const configuration = configurationSchema.parse({ scriptVersion: "1", initialMessage: item.opening, fields, prompts: item.prompts,
    rules: ["Mantener el personaje", "Una pregunta por turno", "Respetar el nivel seleccionado", "No diagnosticar", "No solicitar datos personales innecesarios"] });
  return { key: item.key, data: {
    version: 1, title: item.title, category: item.category, aiRole: item.role, initiator: item.initiator,
    description: `Practica esta situación con un personaje simulado: ${item.role.toLowerCase()}.`,
    context: item.defaultValue, objective: item.objective, estimatedMinMinutes: 10, estimatedMaxMinutes: 15,
    configuration: configuration as Prisma.InputJsonValue,
  } };
});
