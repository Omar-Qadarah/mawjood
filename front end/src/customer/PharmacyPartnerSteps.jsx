export default function PharmacyPartnerSteps({ text }) {
    return <section className="partner-steps" aria-labelledby="partner-steps-title">
        <h2 id="partner-steps-title">{text.stepsTitle}</h2>
        <ol>{text.steps.map(([title, detail]) => <li key={title}><h3>{title}</h3><p>{detail}</p></li>)}</ol>
    </section>;
}
