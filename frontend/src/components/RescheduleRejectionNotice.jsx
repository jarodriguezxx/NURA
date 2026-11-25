import { rescheduleRejectionMessage } from '../modules/paciente/agenda/agendaModel.js'

export default function RescheduleRejectionNotice({ proposal, original, zone }) {
  const message = rescheduleRejectionMessage(proposal, original, zone)
  if (!message) return null
  return <section aria-label={message.title} className="my-3 rounded-xl border border-[#D5DEC0] bg-[#FBFCF8] p-3 text-sm leading-relaxed text-[#45551E] dark:border-[#53613b] dark:bg-[#354126] dark:text-[#d4e3a5]">
    <p className="font-semibold">{message.title}</p>
    <p>{message.description}</p>
    {message.payment && <p>{message.payment}</p>}
  </section>
}
