
import os

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException

load_dotenv()

app = FastAPI(
    title="NURA Social Service",
    version="0.1.0",
)

FACEBOOK_PAGE_ID = os.getenv("FACEBOOK_PAGE_ID")
FACEBOOK_PAGE_ACCESS_TOKEN = os.getenv(
    "FACEBOOK_PAGE_ACCESS_TOKEN"
)

GRAPH_API_URL = "https://graph.facebook.com/v26.0"


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "social_service",
    }


@app.get("/posts")
async def get_facebook_posts():
    if not FACEBOOK_PAGE_ID or not FACEBOOK_PAGE_ACCESS_TOKEN:
        raise HTTPException(
            status_code=500,
            detail="Falta configurar las credenciales de Facebook.",
        )

    url = f"{GRAPH_API_URL}/{FACEBOOK_PAGE_ID}/posts"

    params = {
        "fields": (
            "id,message,created_time,"
            "permalink_url,full_picture"
        ),
        "limit": 10,
        "access_token": FACEBOOK_PAGE_ACCESS_TOKEN,
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, params=params)

        data = response.json()

        
        if response.is_error or "error" in data:
            fb_error = data.get("error", {})
            fb_code = fb_error.get("code")
            fb_subcode = fb_error.get("error_subcode")

            if fb_code == 190:
                raise HTTPException(
                    status_code=503,
                    detail={
                        "code": "FACEBOOK_TOKEN_INVALID",
                        "message": (
                            "El token de Facebook expiró, "
                            "fue revocado o no es válido. "
                            "Es necesario volver a autorizar "
                            "el acceso."
                        ),
                        "facebook_error_code": fb_code,
                        "facebook_error_subcode": fb_subcode,
                    },
                )

            if fb_code in (10, 200):
                raise HTTPException(
                    status_code=403,
                    detail={
                        "code": "FACEBOOK_PERMISSION_ERROR",
                        "message": (
                            "La aplicación no tiene los "
                            "permisos necesarios para acceder "
                            "a las publicaciones."
                        ),
                        "facebook_error_code": fb_code,
                    },
                )

            raise HTTPException(
                status_code=502,
                detail={
                    "code": "FACEBOOK_API_ERROR",
                    "message": (
                        "Facebook no pudo devolver "
                        "las publicaciones."
                    ),
                    "facebook_error_code": fb_code,
                    "facebook_message": fb_error.get("message"),
                },
            )


        return {
            "source": "facebook",
            "count": len(data.get("data", [])),
            "posts": data.get("data", []),
        }

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Facebook tardó demasiado en responder.",
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="No fue posible conectar con Facebook.",
        )
