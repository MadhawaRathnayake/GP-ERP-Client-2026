import { useNavigate, useParams } from "react-router-dom"

import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"

import { useProduct, useUpdateProduct } from "./api"
import { ProductForm } from "./CreateProductPage"

export function EditProductPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const product = useProduct(id)
  const updateProduct = useUpdateProduct()

  return (
    <div className="space-y-4">
      {/* Once loaded, the form puts its own back and save buttons in the top bar. */}
      {!product.isSuccess && (
        <TopBarActions>
          <BackButton to={`/products/${id}`} label="Product" />
        </TopBarActions>
      )}
      {product.isPending ? (
        <PageLoader />
      ) : product.isError ? (
        <QueryError error={product.error} />
      ) : (
        <ProductForm
          title={`Edit ${product.data.sku}`}
          back={{ to: `/products/${id}`, label: product.data.sku }}
          submitLabel="Save changes"
          pending={updateProduct.isPending}
          product={product.data}
          onSubmit={(changes) =>
            updateProduct.mutate({ id, ...changes }, { onSuccess: () => navigate(`/products/${id}`, { replace: true }) })
          }
        />
      )}
    </div>
  )
}
