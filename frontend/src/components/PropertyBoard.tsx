import type { PropertyItem, UnitItem } from "../lib/types";

interface PropertyBoardProps { properties: PropertyItem[]; units: UnitItem[]; }

export function PropertyBoard({ properties, units }: PropertyBoardProps) {
  return (
    <section className="panel property-board">
      <div className="section-title"><span>楼盘和房源</span><strong>客户可见资产池</strong></div>
      <div className="property-grid">
        {properties.map((property) => {
          const propertyUnits = units.filter((unit) => unit.property_id === property.id);
          return (
            <article className="property-card" key={property.id}>
              <div><span className="badge">{property.status}</span><h3>{property.name}</h3><p>{property.description}</p></div>
              <dl>
                <div><dt>区域</dt><dd>{property.city} · {property.district}</dd></div>
                <div><dt>均价</dt><dd>{property.average_price.toLocaleString()} 元/㎡</dd></div>
                <div><dt>地址</dt><dd>{property.address}</dd></div>
              </dl>
              <div className="unit-list">
                {propertyUnits.map((unit) => (
                  <div className="unit-row" key={unit.id}><span>{unit.building}-{unit.room_no}</span><strong>{unit.layout}</strong><em>{unit.total_price_wan}万</em></div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

