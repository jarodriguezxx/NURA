const ratings = [1, 2, 3, 4, 5]

export default function ReviewStars({ value }) {
  return (
    <span role="img" aria-label={`${value} de 5 estrellas`} style={{ color: '#825418', letterSpacing: '.12em' }}>
      {ratings.map((rating) => <span key={rating} aria-hidden="true">{rating <= value ? '★' : '☆'}</span>)}
    </span>
  )
}
