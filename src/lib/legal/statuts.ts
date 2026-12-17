/**
 * Statuts générés à partir du dossier permanent (rédaction propre au cabinet).
 * SAS / SASU, SARL / EURL, SCI / société civile.
 */
import type { Company } from "./types";
import { FORMS, addressText, amountText, dateLong, eur, fiscalEndText, inWords, partyFull, partyName, partyOf, sharesOf, totalShares } from "./helpers";

export interface Article { title: string; text: string[] }

export interface StatutsOptions {
  constitution: boolean;
  liberation?: string;
  depositaire?: string;
  dateDepot?: string;
  apportsNature?: { partyId: string; description: string; valeur: number }[];
  premierExercice?: string;
  dureeMandat?: string;
  actesFormation?: { date: string; nature: string; montant: number }[];
  lieu?: string;
  date?: string;
}

export function buildStatuts(c: Company, o: StatutsOptions): Article[] {
  const fm = FORMS[c.form];
  const isSAS = c.form === "SAS" || c.form === "SASU";
  const isSARL = c.form === "SARL" || c.form === "EURL";
  const civil = fm.civil;
  const holders = c.holdings.length ? [...new Set(c.holdings.map((h) => h.partyId))] : [];
  const nb = totalShares(c) || Math.round(c.capital / (c.nominal || 1));
  const nominal = nb ? c.capital / nb : c.nominal;
  const natureTotal = (o.apportsNature ?? []).reduce((s, a) => s + (Number(a.valeur) || 0), 0);
  const numeraire = c.capital - natureTotal;
  const arts: Article[] = [];
  const A = (title: string, ...text: string[]) => arts.push({ title, text: text.filter(Boolean) });

  A("Forme",
    fm.sole
      ? `La société est une ${fm.long} régie par les dispositions légales et réglementaires en vigueur ainsi que par les présents statuts. Elle ne comporte qu'un associé ; elle peut à toute époque devenir pluripersonnelle par suite de cession ou de transmission de ${fm.titles} ou d'augmentation de capital, puis redevenir unipersonnelle.`
      : `Il est formé entre les propriétaires des ${fm.titles} créées ci-après et de celles qui pourraient l'être ultérieurement une ${fm.long} régie par les dispositions légales et réglementaires en vigueur${civil ? ", notamment les articles 1832 et suivants et 1845 et suivants du code civil," : ""} ainsi que par les présents statuts.`,
    isSAS ? "La société ne peut procéder à une offre au public de titres financiers, sauf dans les cas prévus par la loi." : "");
  A("Objet", `La société a pour objet, en France et à l'étranger :`, c.purpose || "[objet social]",
    civil ? "Et plus généralement toutes opérations de nature civile se rattachant directement ou indirectement à cet objet, pourvu qu'elles ne modifient pas le caractère civil de la société."
      : "Et plus généralement toutes opérations industrielles, commerciales, financières, civiles, mobilières ou immobilières pouvant se rattacher directement ou indirectement à l'objet social ou à tout objet similaire ou connexe, de nature à en favoriser la réalisation ou le développement.");
  A("Dénomination", `La dénomination de la société est : ${c.name || "[dénomination]"}${c.acronym ? `, et son sigle : ${c.acronym}` : ""}.`, `Dans tous les actes et documents émanant de la société, cette dénomination doit être précédée ou suivie immédiatement des mots « ${fm.long} » ou des initiales « ${fm.label} » et de l'énonciation du montant du capital social.`);
  A("Siège social", `Le siège social est fixé au ${addressText(c.address)}.`,
    civil ? "Il peut être transféré en tout autre lieu par décision collective extraordinaire des associés."
      : isSAS ? `Il peut être transféré en tout autre endroit du territoire français par décision du Président${c.clauses.transfertSiegePresident ? "" : " sous réserve de ratification"}, qui est alors habilité à modifier les statuts en conséquence, et en tout autre lieu par décision collective extraordinaire des associés.`
        : "Il peut être transféré sur le territoire français par décision de la gérance, sous réserve de ratification par décision des associés représentant plus de la moitié des parts sociales, et en tout autre lieu par décision collective extraordinaire.");
  A("Durée", `La durée de la société est fixée à ${inWords(c.duration)} (${c.duration}) années à compter de son immatriculation au registre du commerce et des sociétés, sauf dissolution anticipée ou prorogation.`);

  // Apports et capital
  const apports: string[] = [];
  if (numeraire > 0) {
    if (fm.sole) apports.push(`L'associé unique, ${partyFull(partyOf(c, holders[0]))}, apporte à la société une somme en numéraire de ${amountText(numeraire)}.`);
    else apports.push(`Les associés apportent à la société les sommes en numéraire suivantes :`, ...holders.map((id) => `– ${partyName(partyOf(c, id))} : ${eur(sharesOf(c, id) * nominal - (o.apportsNature ?? []).filter((a) => a.partyId === id).reduce((s, a) => s + (Number(a.valeur) || 0), 0))}`), `soit au total une somme de ${amountText(numeraire)}.`);
    if (o.constitution) apports.push(`Cette somme, ${o.liberation === "100" || !o.liberation ? "intégralement libérée" : o.liberation === "50" ? "libérée à concurrence de la moitié" : "libérée à concurrence du cinquième"}, a été déposée à un compte ouvert au nom de la société en formation auprès de ${o.depositaire || "[dépositaire]"}, ainsi qu'il résulte du certificat établi le ${dateLong(o.dateDepot)}.${o.liberation && o.liberation !== "100" ? ` Le solde sera libéré en une ou plusieurs fois sur appel ${isSAS ? "du Président" : "de la gérance"}, dans un délai de cinq ans à compter de l'immatriculation.` : ""}`);
  }
  for (const a of o.apportsNature ?? []) apports.push(`${partyName(partyOf(c, a.partyId))} apporte à la société le bien suivant : ${a.description}, évalué à ${eur(a.valeur)}.`);
  if (!apports.length) apports.push(`Les apports sont ceux constatés lors de la constitution de la société et des opérations ultérieures sur le capital, pour un montant total égal au capital social.`);
  A("Apports", ...apports);
  A("Capital social", `Le capital social est fixé à ${amountText(c.capital)}. Il est divisé en ${inWords(nb)} (${nb}) ${fm.titles} de ${eur(nominal)} chacune${c.variableCapital ? "" : ""}, ${o.constitution && o.liberation && o.liberation !== "100" ? "souscrites en totalité et partiellement libérées" : "entièrement souscrites et libérées"}${isSARL || civil ? ", réparties entre les associés en proportion de leurs apports" : ""}.`,
    ...(isSARL || civil ? holders.map((id) => `– ${partyName(partyOf(c, id))} : ${sharesOf(c, id)} ${fm.titles}`) : []),
    isSARL || civil ? `Total : ${nb} ${fm.titles}.` : "");
  A("Modification du capital", `Le capital social peut être augmenté, réduit ou amorti dans les conditions prévues par la loi, par décision collective extraordinaire des associés${fm.sole ? " ou de l'associé unique" : ""}, qui peut déléguer ${isSAS ? "au Président" : "à la gérance"} les pouvoirs nécessaires pour réaliser l'opération.`, isSAS ? "En cas d'augmentation de capital en numéraire, les associés disposent, proportionnellement au nombre de leurs actions, d'un droit préférentiel de souscription, auquel ils peuvent renoncer à titre individuel ou qui peut être supprimé dans les conditions légales." : "");
  if (isSAS) {
    A("Forme et inscription des actions", "Les actions sont obligatoirement nominatives. Elles donnent lieu à une inscription en compte au nom de leur titulaire dans un registre des mouvements de titres et des comptes individuels tenus par la société. Toute transmission résulte d'un virement de compte à compte sur production d'un ordre de mouvement signé du cédant.");
  } else {
    A("Parts sociales", `Les parts sociales ne peuvent être représentées par des titres négociables. Les droits de chaque associé résultent seulement des présents statuts, des actes modificatifs et des cessions régulièrement signifiées et publiées.`);
  }
  A("Droits et obligations attachés aux titres", `Chaque ${fm.title1} donne droit, dans les bénéfices et l'actif social, à une part proportionnelle à la quotité du capital qu'elle représente, et donne droit à une voix dans les décisions collectives.`,
    civil ? `Les associés répondent indéfiniment des dettes sociales à proportion de leur part dans le capital social à la date de l'exigibilité ou au jour de la cessation des paiements, conformément à l'article 1857 du code civil. Les créanciers ne peuvent poursuivre le paiement des dettes sociales contre un associé qu'après avoir préalablement et vainement poursuivi la société.`
      : `Les associés ne supportent les pertes qu'à concurrence de leurs apports. La propriété d'une ${fm.title1} emporte de plein droit adhésion aux statuts et aux décisions collectives des associés.`);

  // Transmission
  if (isSAS) {
    const t: string[] = [];
    if (fm.sole) t.push("Les cessions et transmissions d'actions par l'associé unique sont libres.");
    else {
      t.push("Les actions se transmettent par virement de compte à compte dans les conditions prévues par la loi.");
      if (c.clauses.inalienabiliteMois) t.push(`Les actions sont inaliénables pendant une durée de ${c.clauses.inalienabiliteMois} mois à compter de leur émission, sauf accord unanime des associés.`);
      if (c.clauses.preemption) t.push("Toute cession d'actions, à titre onéreux, au profit d'un tiers ou d'un associé est soumise au droit de préemption des autres associés, qui disposent d'un délai de trente jours à compter de la notification du projet de cession pour l'exercer, au prorata de leur participation.");
      t.push(c.clauses.agrement
        ? "Les cessions d'actions au profit de tiers non associés sont soumises à l'agrément préalable de la collectivité des associés statuant à la majorité prévue pour les décisions extraordinaires, le cédant prenant part au vote. Le projet de cession est notifié à la société ; la décision est notifiée au cédant dans un délai de trois mois. En cas de refus d'agrément, la société est tenue, dans un délai de trois mois, d'acquérir ou de faire acquérir les actions à un prix fixé d'un commun accord ou, à défaut, à dire d'expert dans les conditions de l'article 1843-4 du code civil."
        : "Les cessions d'actions sont libres.");
    }
    A("Transmission des actions", ...t);
  } else if (isSARL) {
    A("Cession et transmission des parts sociales", fm.sole ? "Les cessions de parts par l'associé unique sont libres."
      : "Les parts sociales sont librement cessibles entre associés, ainsi qu'entre conjoints, ascendants et descendants. Elles ne peuvent être cédées à des tiers étrangers à la société qu'avec le consentement de la majorité des associés représentant au moins la moitié des parts sociales, dans les conditions de l'article L. 223-14 du code de commerce.",
      "La cession des parts sociales doit être constatée par écrit. Elle est rendue opposable à la société dans les formes prévues à l'article 1690 du code civil ou par dépôt d'un original de l'acte au siège social contre remise par le gérant d'une attestation de ce dépôt ; elle n'est opposable aux tiers qu'après accomplissement de ces formalités et dépôt au registre du commerce et des sociétés.");
  } else {
    A("Cession et transmission des parts sociales", "Les parts sociales ne peuvent être cédées, y compris entre associés, qu'avec l'agrément de la collectivité des associés statuant à l'unanimité. Le projet de cession est notifié à la société et à chacun des associés.", "La cession est constatée par écrit et rendue opposable à la société et aux tiers dans les formes prévues par l'article 1865 du code civil et par la publication au registre du commerce et des sociétés.", "En cas de décès d'un associé, la société continue avec ses héritiers ou légataires, sous réserve de leur agrément par les associés survivants statuant à l'unanimité.");
  }

  // Direction
  const mgr = c.officers.filter((x) => x.role === fm.manager);
  if (isSAS) {
    A("Président", "La société est représentée, dirigée et administrée par un Président, personne physique ou morale, associée ou non. Lorsqu'une personne morale est nommée Président, ses dirigeants sont soumis aux mêmes conditions et obligations et encourent les mêmes responsabilités civile et pénale que s'ils étaient Président en leur nom propre.",
      `Le Président est nommé ${fm.sole ? "par l'associé unique" : "par décision collective ordinaire des associés"}, pour une durée ${o.dureeMandat && o.dureeMandat !== "indéterminée" ? `de ${o.dureeMandat}` : "déterminée ou non"} fixée dans la décision de nomination. Il peut être révoqué à tout moment par la même décision, sans qu'un juste motif soit nécessaire.`,
      "Le Président représente la société à l'égard des tiers. Il est investi des pouvoirs les plus étendus pour agir en toute circonstance au nom de la société, dans la limite de l'objet social et des pouvoirs expressément attribués par la loi et les statuts aux décisions collectives des associés.",
      `Sur proposition du Président, ${fm.sole ? "l'associé unique" : "la collectivité des associés"} peut nommer un ou plusieurs directeurs généraux ou directeurs généraux délégués, personnes physiques, qui disposent à l'égard des tiers des mêmes pouvoirs que le Président.`);
  } else {
    A("Gérance", `La société est gérée par un ou plusieurs gérants, ${civil ? "personnes physiques ou morales" : "personnes physiques"}, associés ou non, nommés ${fm.sole ? "par l'associé unique" : civil ? "par décision des associés représentant plus de la moitié des parts sociales" : "par décision des associés représentant plus de la moitié des parts sociales"}, avec ou sans limitation de durée.`,
      civil ? "Dans les rapports avec les tiers, le gérant engage la société par les actes entrant dans l'objet social. Dans les rapports entre associés, il peut accomplir tous les actes de gestion que demande l'intérêt de la société ; toutefois, les acquisitions, cessions ou constitutions de sûretés portant sur des immeubles requièrent l'autorisation préalable des associés statuant à la majorité extraordinaire."
        : "Dans les rapports avec les tiers, le gérant est investi des pouvoirs les plus étendus pour agir en toute circonstance au nom de la société, sous réserve des pouvoirs que la loi attribue expressément aux associés.",
      `Le gérant peut être révoqué par décision des associés représentant plus de la moitié des parts sociales${civil ? "" : ", la révocation sans juste motif pouvant donner lieu à dommages et intérêts"}.`);
  }
  A("Rémunération des dirigeants", `La rémunération ${isSAS ? "du Président et, le cas échéant, des directeurs généraux" : "de la gérance"} est fixée par décision ${fm.sole ? "de l'associé unique" : "collective ordinaire des associés"}. Les dirigeants ont droit au remboursement de leurs frais de représentation et de déplacement sur justificatifs.`);
  if (!civil) {
    A("Conventions réglementées", isSAS
      ? (fm.sole ? "Les conventions intervenues directement ou par personne interposée entre la société et son dirigeant ou son associé unique sont mentionnées au registre des décisions, conformément à l'article L. 227-10 du code de commerce."
        : "Le Président, ou le commissaire aux comptes s'il en a été désigné, présente aux associés un rapport sur les conventions intervenues, directement ou par personne interposée, entre la société et son Président, l'un de ses dirigeants, l'un de ses associés disposant d'une fraction des droits de vote supérieure à 10 % ou, s'il s'agit d'une société associée, la société la contrôlant. Les associés statuent sur ce rapport lors de la décision statuant sur les comptes de l'exercice. Ces dispositions ne s'appliquent pas aux conventions portant sur des opérations courantes conclues à des conditions normales.")
      : "Les conventions intervenues entre la société et l'un de ses gérants ou associés sont soumises aux dispositions de l'article L. 223-19 du code de commerce.");
    A("Commissaires aux comptes", "La collectivité des associés désigne, lorsque la loi l'exige ou lorsqu'elle le juge utile, un ou plusieurs commissaires aux comptes, qui exercent leur mission conformément à la loi.");
  }

  // Décisions collectives
  if (fm.sole) {
    A("Décisions de l'associé unique", `L'associé unique exerce les pouvoirs dévolus par la loi et les statuts à la collectivité des associés. Il ne peut déléguer ces pouvoirs. Ses décisions sont répertoriées dans un registre coté et paraphé ; elles prennent la forme de procès-verbaux signés par lui.`, `L'associé unique approuve les comptes annuels dans les six mois de la clôture de l'exercice.`);
  } else if (isSAS) {
    A("Décisions collectives", "Relèvent de la compétence de la collectivité des associés : l'approbation des comptes et l'affectation du résultat, la nomination et la révocation des dirigeants et des commissaires aux comptes, les modifications des statuts, les opérations sur le capital, les fusions, scissions, apports partiels d'actif, la transformation, la dissolution et la liquidation de la société, ainsi que toute décision que la loi réserve aux associés.",
      "Les décisions collectives sont prises, à l'initiative du Président ou d'un ou plusieurs associés représentant au moins 10 % du capital, en assemblée générale, y compris par visioconférence, par consultation écrite, ou résultent du consentement unanime des associés exprimé dans un acte. Les assemblées sont convoquées au moins huit jours à l'avance par tout moyen écrit.",
      `Les décisions ordinaires sont adoptées à la ${c.clauses.majoriteOrdinaire}. Les décisions extraordinaires, qui sont celles emportant modification des statuts, sont adoptées à la ${c.clauses.majoriteExtraordinaire}. Les décisions emportant augmentation des engagements des associés, ainsi que celles visées aux articles L. 227-3 et L. 227-19 du code de commerce, sont prises à l'unanimité.`,
      "Les décisions collectives sont constatées par des procès-verbaux établis sur un registre spécial et signés par le Président et, le cas échéant, par le président de séance.");
  } else if (isSARL) {
    A("Décisions collectives", "Les décisions collectives sont prises en assemblée ou, sauf pour l'approbation des comptes, par consultation écrite ou par consentement de tous les associés exprimé dans un acte. Les assemblées sont convoquées par la gérance par lettre recommandée quinze jours au moins avant la réunion.",
      "Les décisions ordinaires sont adoptées par un ou plusieurs associés représentant plus de la moitié des parts sociales ; à défaut, sur seconde consultation, à la majorité des votes émis. Les modifications des statuts sont décidées par les associés représentant au moins les deux tiers des parts détenues par les associés présents ou représentés, l'assemblée ne délibérant valablement que si les associés présents ou représentés possèdent au moins, sur première convocation, le quart des parts et, sur deuxième convocation, le cinquième de celles-ci, conformément à l'article L. 223-30 du code de commerce. L'unanimité est requise pour augmenter les engagements des associés.",
      "Les délibérations sont constatées par des procès-verbaux signés par le ou les gérants et, le cas échéant, par le président de séance.");
  } else {
    A("Décisions collectives", "Les décisions collectives sont prises en assemblée, par consultation écrite ou par acte unanime. Les décisions ordinaires sont prises à la majorité des parts sociales ; les décisions extraordinaires, qui sont celles emportant modification des statuts ou portant sur des actes de disposition immobiliers, sont prises à la majorité des trois quarts des parts sociales ; l'unanimité est requise pour l'agrément des cessions et pour l'augmentation des engagements des associés.",
      "La gérance doit, au moins une fois dans l'année, rendre compte de sa gestion aux associés par un rapport écrit d'ensemble sur l'activité de la société au cours de l'année ou de l'exercice écoulé, conformément à l'article 1856 du code civil.");
  }
  A("Exercice social", `L'exercice social commence le lendemain du ${fiscalEndText(c.fiscalYearEnd)} et se termine le ${fiscalEndText(c.fiscalYearEnd)} de chaque année.${o.constitution && o.premierExercice ? ` Par exception, le premier exercice commencera à la date d'immatriculation de la société et sera clos le ${dateLong(o.premierExercice)}.` : ""}`);
  A("Comptes annuels et affectation du résultat",
    civil ? "Il est tenu une comptabilité régulière des opérations sociales. Le bénéfice ou la perte de l'exercice est réparti entre les associés à proportion de leurs droits sociaux, sauf décision contraire de la collectivité des associés de l'affecter en réserve ou en report à nouveau."
      : `${isSAS ? "Le Président" : "La gérance"} établit les comptes annuels et, le cas échéant, le rapport de gestion. Sur le bénéfice de l'exercice, diminué le cas échéant des pertes antérieures, il est prélevé 5 % au moins pour constituer la réserve légale, ce prélèvement cessant d'être obligatoire lorsque cette réserve atteint le dixième du capital social. Le bénéfice distribuable est réparti entre les associés à proportion de leurs droits, après affectation éventuelle aux réserves ou au report à nouveau décidée par la collectivité des associés.`);
  if (!civil) A("Capitaux propres inférieurs à la moitié du capital", "Si, du fait des pertes constatées dans les documents comptables, les capitaux propres de la société deviennent inférieurs à la moitié du capital social, les associés décident, dans les quatre mois qui suivent l'approbation des comptes ayant fait apparaître ces pertes, s'il y a lieu à dissolution anticipée de la société, dans les conditions prévues par la loi.");
  A("Transformation", `La société peut être transformée en société d'une autre forme dans les conditions prévues par la loi.`);
  A("Dissolution et liquidation", "À l'expiration de la société ou en cas de dissolution anticipée, la décision collective des associés règle le mode de liquidation et nomme un ou plusieurs liquidateurs dont elle détermine les pouvoirs. Le boni de liquidation est réparti entre les associés à proportion de leurs droits." + (fm.sole ? " Lorsque l'associé unique est une personne morale, la dissolution entraîne, dans les conditions de l'article 1844-5 du code civil, la transmission universelle du patrimoine de la société à l'associé unique, sans qu'il y ait lieu à liquidation." : ""));
  A("Contestations", "Les contestations qui pourraient s'élever pendant la durée de la société ou de sa liquidation, entre les associés ou entre la société et les associés, au sujet des affaires sociales, sont soumises aux tribunaux compétents du lieu du siège social.");

  if (o.constitution) {
    A(`Nomination du premier ${fm.managerLabel}`, mgr.length
      ? `Est nommé${(partyOf(c, mgr[0].partyId) as any)?.civility === "Mme" ? "e" : ""} premier ${fm.managerLabel} de la société, pour une durée ${o.dureeMandat && o.dureeMandat !== "indéterminée" ? `de ${o.dureeMandat}` : "indéterminée"} : ${partyFull(partyOf(c, mgr[0].partyId))}, qui déclare accepter ces fonctions et n'être frappé${(partyOf(c, mgr[0].partyId) as any)?.civility === "Mme" ? "e" : ""} d'aucune mesure susceptible de lui en interdire l'exercice.`
      : `[Premier ${fm.managerLabel} à désigner]`);
    A("Actes accomplis pour le compte de la société en formation", (o.actesFormation ?? []).length
      ? `Un état des actes accomplis pour le compte de la société en formation, avec l'indication pour chacun d'eux de l'engagement qui en résulterait pour la société, est annexé aux présents statuts. La signature des statuts emportera reprise de ces engagements par la société lorsque celle-ci aura été immatriculée.`
      : "Il n'a été accompli aucun acte pour le compte de la société en formation.",
      `Les associés donnent mandat ${isSAS ? "au Président" : "au gérant"} de prendre, pour le compte de la société, les engagements nécessaires à son immatriculation ; ces engagements seront réputés avoir été souscrits dès l'origine par la société.`);
    A("Frais et formalités", "Les frais et droits afférents à la constitution de la société sont pris en charge par la société et portés au compte des frais d'établissement. Tous pouvoirs sont donnés au porteur d'un original des présentes pour accomplir les formalités de publicité, de dépôt et d'immatriculation.");
  }
  return arts;
}
