export default function PharmacyPartnerHero({ text, photo, signup }) {
    return <section className="partner-hero">
        <div className="partner-intro">
            <h1 id="partner-title">{text.title}</h1>
            <p>{text.lead}</p>
            <a className="partner-button" href={signup}>{text.register}</a>
        </div>
        <img className="partner-photo" src={photo} alt="" decoding="async" />
    </section>;
}
