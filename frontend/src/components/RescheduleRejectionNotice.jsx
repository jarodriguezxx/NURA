import { rescheduleRejectionMessage } from '../modules/paciente/agenda/agendaModel.js'

export default function RescheduleRejectionNotice({ proposal, original, zone }) {
  const message = rescheduleRejectionMessage(proposal, original, zone)
  if (!message) return null
  return <section aria-label={message.title} className="my-3 rounded-xl border border-[#D5DEC0] bg-[#FBFCF8] p-3 text-sm leading-relaxed text-[#45551E]">
    <p className="font-semibold">{message.title}</p>
    <p>{message.description}</p>
    {message.payment && <p>{message.payment}</p>}
  </section>
}
