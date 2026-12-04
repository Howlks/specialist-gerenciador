// Texts and sample data of the Cubo & Raio work-order app (a made-up bike workshop).
// Every text is "português|English". Sample dates are offsets from today, so the board always looks current.

export const BOARD = ['queue', 'stand', 'parts', 'ready']
export const ALL = [...BOARD, 'done']
export const TYPES = ['city', 'road', 'mtb', 'gravel', 'folding', 'kids', 'cargo', 'ebike']

const L = (s) => {
  const [pt, en] = s.split('|')
  return { pt, en: en ?? pt }
}

const RAW_STR = {
  queue: 'Na fila|In queue', stand: 'Na bancada|On the stand', parts: 'Esperando peça|Needs parts', ready: 'Pronta|Ready', done: 'Entregue|Picked up',
  queue_s: 'Fila|Queue', stand_s: 'Bancada|Stand', parts_s: 'Peça|Parts', ready_s: 'Pronta|Ready', done_s: 'Entregue|Picked up',
  city: 'Urbana|City', road: 'Speed|Road', mtb: 'Mountain bike|Mountain', gravel: 'Gravel|Gravel', folding: 'Dobrável|Folding', kids: 'Infantil|Kids', cargo: 'Cargueira|Cargo', ebike: 'Elétrica|E-bike',
  open: '<b>{n}</b> em aberto|<b>{n}</b> open',
  late: '<b>{n}</b> atrasada|<b>{n}</b> overdue', lateN: '<b>{n}</b> atrasadas|<b>{n}</b> overdue',
  dueToday: '<b>{n}</b> vence hoje|<b>{n}</b> due today', dueTodayN: '<b>{n}</b> vencem hoje|<b>{n}</b> due today',
  readyC: '<b>{n}</b> pronta para retirar|<b>{n}</b> ready for pickup', readyCN: '<b>{n}</b> prontas para retirar|<b>{n}</b> ready for pickup',
  dLate: 'Atrasada {n} d|{n} d late', dToday: 'Vence hoje|Due today', dTomorrow: 'Amanhã|Tomorrow', dueOn: 'Prazo {d}|Due {d}',
  urgent: 'Urgente|Urgent', tasksDone: 'tarefas feitas|tasks done',
  moveTo: 'Mover {id} para {s}|Move {id} to {s}', addIn: 'Nova ordem em {s}|New order in {s}',
  emptyCol: 'Nada aqui. Arraste uma ordem para cá.|Nothing here. Drag an order here.', noMatchCol: 'Nada com essa busca.|Nothing matches.',
  results: '{n} ordem encontrada para “{q}”|{n} order found for “{q}”', resultsN: '{n} ordens encontradas para “{q}”|{n} orders found for “{q}”',
  clear: 'Limpar busca|Clear search', sortNote: 'Urgentes primeiro, depois por prazo|Urgent first, then by due date',
  fOpen: 'Abertas|Open', fAll: 'Todas|All', filterBy: 'Filtrar por etapa|Filter by stage',
  cId: 'Nº|No.', cService: 'Serviço|Job', cCustomer: 'Cliente|Customer', cBike: 'Tipo|Type', cStatus: 'Etapa|Stage', cDue: 'Prazo|Due', cTasks: 'Tarefas|Tasks',
  listCap: 'Ordens de serviço, clique no título de uma coluna para ordenar|Work orders, click a column title to sort',
  listEmpty: 'Nenhuma ordem aqui.|No orders here.',
  ovOpen: 'ordens em aberto|open orders', ovStages: 'Por etapa|By stage', ovDue: 'Prazos|Deadlines', ovWeek: 'Próximos 7 dias|Next 7 days',
  ovLate: 'Atrasadas|Overdue', ovToday: 'Vencem hoje|Due today', ovTomorrow: 'Amanhã|Tomorrow', ovReady: 'Prontas para retirar|Ready for pickup',
  weekItem: '{d}: {n} ordem|{d}: {n} order', weekItemN: '{d}: {n} ordens|{d}: {n} orders',
  stage: 'Etapa|Stage', checkin: 'Entrada|Checked in', due: 'Prazo|Due', type: 'Tipo|Type',
  tasks: 'Tarefas|Tasks', partsL: 'Peças|Parts', notes: 'Observações|Notes', history: 'Histórico|History',
  noTasks: 'Sem tarefas.|No tasks.', noParts: 'Nenhuma peça.|No parts.', noNotes: 'Sem observações.|No notes.',
  hIn: 'Entrou na oficina|Checked in', hMove: 'Foi para {s}|Moved to {s}', hEdit: 'Dados editados|Details edited',
  edit: 'Editar|Edit', del: 'Excluir|Delete', close: 'Fechar|Close', go_stand: 'Levar para a bancada|Move to the stand', go_parts: 'Esperar peça|Wait for parts', go_ready: 'Marcar como pronta|Mark ready', go_done: 'Marcar como entregue|Mark picked up',
  newTitle: 'Nova ordem de serviço|New work order', editTitle: 'Editar a ordem {id}|Edit order {id}',
  partName: 'Nome da peça|Part name', partNameN: 'Peça {i}|Part {i}', qty: 'Quantidade|Quantity', qtyN: 'Quantidade da peça {i}|Quantity of part {i}', rmPart: 'Remover a peça {i}|Remove part {i}',
  eCustomer: 'Informe o nome do cliente.|Enter the customer’s name.', eBike: 'Descreva a bicicleta.|Describe the bike.', eService: 'Diga qual é o serviço.|Say what the job is.',
  eDue: 'Escolha uma data.|Pick a date.', eDueBefore: 'O prazo não pode ser antes da entrada ({d}).|The due date can’t be before check-in ({d}).',
  eTasks: 'No máximo 12 tarefas, com até 80 letras cada.|Up to 12 tasks, 80 characters each.',
  eQty: 'Quantidade de 1 a 99.|Quantity from 1 to 99.', ePart: 'Dê um nome à peça.|Name the part.', eForm: 'Corrija os campos marcados.|Fix the marked fields.',
  tCreated: 'Ordem {id} criada.|Order {id} created.', tSaved: 'Alterações salvas.|Changes saved.', tDeleted: 'Ordem {id} excluída.|Order {id} deleted.',
  tDelivered: 'Ordem {id} entregue ao cliente.|Order {id} picked up.', tReset: 'Dados de exemplo restaurados.|Sample data restored.', tUndone: 'Desfeito.|Undone.',
  tSaveErr: 'Não deu para salvar no navegador.|Could not save in the browser.',
  moved: 'Ordem {id} foi para {s}.|Order {id} moved to {s}.',
  storeIdb: 'Salvo neste navegador, num banco IndexedDB. Nada vai para um servidor.|Saved in this browser, in an IndexedDB database. Nothing goes to a server.',
  storeMem: 'Este navegador bloqueou o banco local: as mudanças valem até fechar a aba.|This browser blocked the local database: changes last until the tab closes.',
  storeDemo: 'Demonstração: usa uma cópia dos exemplos e não salva nada.|Demo: uses a copy of the samples and saves nothing.',
}
export const STR = Object.fromEntries(Object.entries(RAW_STR).map(([k, v]) => [k, L(v)]))

// [number, stage, customer, bike type, bike, job, due in days, urgent, tasks (+ = done), parts (name*qty), notes]
const RAW = [
  [1041, 'queue', 'Iara S.', 'city', 'Urbana aro 26 · verde-musgo|26" city bike · moss green', 'Revisão geral|General tune-up', 3, 0, 'Lubrificar a corrente|Lube the chain;Regular o câmbio|Index the gears;Ajustar os freios|Adjust the brakes;Calibrar os pneus|Set tire pressure', '', 'Conferir um estalo no pedal esquerdo.|Check a clicking noise in the left pedal.'],
  [1048, 'queue', 'Davi R.', 'mtb', 'MTB aro 29 · preta fosca|29er mountain bike · matte black', 'Sangria do freio hidráulico|Hydraulic brake bleed', 2, 0, 'Sangrar o freio dianteiro|Bleed the front brake;Sangrar o freio traseiro|Bleed the rear brake;Conferir as pastilhas|Check the pads', 'Óleo mineral, frasco|Mineral oil, bottle*1;Pastilha de freio|Brake pad*2', 'O manete dianteiro encosta no guidão.|The front lever pulls all the way to the bar.'],
  [1050, 'queue', 'Sofia L.', 'kids', 'Infantil aro 16 · amarela|16" kids bike · yellow', 'Tirar as rodinhas e ajustar o selim|Remove training wheels, set saddle', 1, 0, 'Retirar as rodinhas|Remove the training wheels;Baixar o selim|Lower the saddle', '', ''],
  [1052, 'queue', 'Ícaro T.', 'gravel', 'Gravel 700c · areia|Gravel 700c · sand', 'Troca da fita de guidão|Bar tape replacement', 5, 0, 'Remover a fita antiga|Remove the old tape;Enrolar a fita nova|Wrap the new tape', 'Fita de guidão|Bar tape*1', 'Prefere fita preta.|Prefers black tape.'],
  [1039, 'stand', 'Lúcia M.', 'road', 'Speed 700c · azul-petróleo|Road 700c · teal', 'Troca de corrente e cassete|Chain and cassette swap', 0, 1, '+Medir o desgaste da corrente|Measure chain wear;+Trocar o cassete 11-32|Fit the 11-32 cassette;Trocar a corrente 11v|Fit the 11-speed chain;Regular o câmbio traseiro|Index the rear derailleur;Teste na rua|Road test', 'Corrente 11v|11-speed chain*1;Cassete 11-32|11-32 cassette*1', 'Prova no domingo; precisa sair hoje.|Race on Sunday; it has to go out today.'],
  [1043, 'stand', 'Tadeu A.', 'cargo', 'Cargueira · baú de madeira|Cargo bike · wooden box', 'Centragem da roda traseira|Rear wheel truing', 1, 0, '+Trocar os raios quebrados|Replace the broken spokes;Tensionar os raios|Tension the spokes;Centrar o aro|True the rim', 'Raio 2,0 mm|2.0 mm spoke*4', 'Usa a bicicleta para entregas.|Uses the bike for deliveries.'],
  [1045, 'stand', 'Marina C.', 'folding', 'Dobrável aro 20 · vermelha|20" folding bike · red', 'Ajuste da dobradiça e do câmbio|Hinge and gear adjustment', 2, 0, '+Limpar a dobradiça|Clean the hinge;Ajustar a trava|Adjust the latch;Regular o câmbio|Index the gears', '', ''],
  [1046, 'stand', 'Bento F.', 'ebike', 'Elétrica urbana · grafite|City e-bike · graphite', 'Troca do pneu traseiro e da câmara|Rear tire and tube swap', 3, 0, 'Trocar o pneu|Fit the tire;Trocar a câmara|Fit the tube;Conferir o freio traseiro|Check the rear brake', 'Pneu 700x40|700x40 tire*1;Câmara 700c|700c tube*1', ''],
  [1036, 'parts', 'Helena V.', 'mtb', 'MTB aro 27,5 · laranja|27.5" mountain bike · orange', 'Kit de retentores da suspensão|Fork seal kit', 4, 0, '+Desmontar a suspensão|Strip the fork;Trocar os retentores|Fit the new seals;Trocar o óleo|Change the oil', 'Kit de retentores 32 mm|32 mm seal kit*1;Óleo de suspensão|Fork oil*1', 'Peça pedida; chega em dois dias.|Part ordered; it arrives in two days.'],
  [1040, 'parts', 'Otávio B.', 'road', 'Speed antiga · aço cromado|Vintage road bike · chrome steel', 'Revisão do movimento central|Bottom bracket overhaul', -2, 0, '+Remover o pedivela|Remove the crankset;+Limpar a caixa|Clean the shell;Instalar o movimento novo|Fit the new bottom bracket', 'Movimento central BSA|BSA bottom bracket*1;Graxa, bisnaga|Grease, tube*1', 'O fornecedor atrasou a entrega.|The supplier is late.'],
  [1044, 'parts', 'Nádia P.', 'city', 'Urbana · creme com cestinha|City bike · cream with basket', 'Troca do câmbio traseiro|Rear derailleur swap', 3, 0, 'Instalar o câmbio|Fit the derailleur;Trocar o cabo|Replace the cable;Regular as marchas|Index the gears', 'Câmbio traseiro 8v|8-speed rear derailleur*1;Cabo de câmbio|Shift cable*1', ''],
  [1035, 'ready', 'Joana K.', 'gravel', 'Gravel 700c · verde-oliva|Gravel 700c · olive', 'Revisão completa|Full service', 0, 0, '+Lavar e desengraxar|Wash and degrease;+Revisar os rolamentos|Service the bearings;+Regular câmbio e freios|Tune gears and brakes', '', 'Avisada por mensagem às 9h.|Messaged at 9 a.m.'],
  [1037, 'ready', 'Rui D.', 'kids', 'Infantil aro 20 · azul|20" kids bike · blue', 'Ajuste dos freios|Brake adjustment', -1, 0, '+Trocar as sapatas|Replace the brake shoes;+Ajustar os cabos|Adjust the cables', 'Sapata de freio|Brake shoe*2', ''],
  [1042, 'ready', 'Celina G.', 'city', 'Urbana aro 28 · bege|28" city bike · beige', 'Troca de selim e manoplas|Saddle and grips swap', 1, 0, '+Trocar o selim|Fit the saddle;+Trocar as manoplas|Fit the grips', 'Selim largo|Wide saddle*1;Manopla|Grip*2', ''],
  [1031, 'done', 'Vitor N.', 'road', 'Speed 700c · branca|Road 700c · white', 'Regulagem do câmbio|Gear tune', -4, 0, '+Regular o câmbio|Index the gears', '', ''],
  [1033, 'done', 'Aurora E.', 'folding', 'Dobrável aro 16 · preta|16" folding bike · black', 'Troca de câmara|Tube swap', -3, 0, '+Trocar a câmara|Fit the tube', 'Câmara aro 16|16" tube*1', ''],
  [1034, 'done', 'Caio J.', 'mtb', 'MTB aro 29 · cinza|29er mountain bike · grey', 'Lavagem e lubrificação|Wash and lube', -2, 0, '+Lavar|Wash;+Lubrificar|Lube', '', ''],
]

const pad = (n) => String(n).padStart(2, '0')
const shift = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(y, m - 1, d + n)
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`
}

/** The sample orders in one language, dated around `today` (YYYY-MM-DD). */
export function sample(lang, today) {
  const pick = (s) => L(s)[lang] || L(s).pt
  const orders = RAW.map(([id, status, customer, type, bike, service, due, urgent, tasks, parts, notes]) => {
    const end = Math.min(-1, due)
    const received = status === 'queue' ? -(1 + (id % 2)) : end - (2 + (id % 4))
    const path = status === 'done' ? ['queue', 'stand', 'ready', 'done'] : status === 'ready' ? ['queue', 'stand', 'ready'] : status === 'parts' ? ['queue', 'stand', 'parts'] : status === 'stand' ? ['queue', 'stand'] : ['queue']
    const steps = path.length - 1
    const history = path.map((s, k) => {
      const day = steps ? received + Math.round((k * (end - received)) / steps) : received
      return { at: `${shift(today, day)}T${pad(8 + ((id + k * 5) % 10))}:${pad(((id * 7 + k * 13) % 6) * 10)}`, s }
    })
    return {
      id, status, customer, type, urgent: !!urgent,
      bike: pick(bike), service: pick(service),
      due: shift(today, due), received: shift(today, received),
      tasks: tasks ? tasks.split(';').map((x) => ({ text: pick(x.replace(/^\+/, '')), done: x[0] === '+' })) : [],
      parts: parts ? parts.split(';').map((x) => { const [n, q] = x.split('*'); return { name: pick(n), qty: +q } }) : [],
      notes: notes ? pick(notes) : '',
      history,
    }
  })
  return { orders, seq: 1053 }
}
