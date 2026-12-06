import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'

function Brand({ inverse = false }) {
  return (
    <Link className={`brand${inverse ? ' brand-inverse' : ''}`} to="/" aria-label="KTDA Spatial Supply Chain Intelligence home">
      <span className="brand-mark"><Icon name="map" scale="s" /></span>
      <span className="brand-name">
        <strong>KTDA</strong>
        <span>Spatial Supply Chain Intelligence</span>
      </span>
    </Link>
  )
}

export default Brand
