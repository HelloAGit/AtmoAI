"""Optional local display. The public Firebase app is at https://atmo-ai.web.app."""
import asyncio

import streamlit as st

from core.pipeline import run_atmospheric_analysis

st.set_page_config(page_title="AtmoAI", layout="centered")
st.title("AtmoAI")
st.write("Get a rough cloud-cover estimate from a sky photograph.")
uploaded = st.file_uploader("Choose a daylight sky photo", type=["jpg", "jpeg", "png"])
if uploaded is not None:
    image_bytes = uploaded.read()
    if len(image_bytes) > 8 * 1024 * 1024:
        st.error("Choose an image no larger than 8 MB.")
    else:
        with st.spinner("Looking at your photo..."):
            try:
                report = asyncio.run(run_atmospheric_analysis(image_bytes))
            except ValueError:
                st.error("This image could not be read. Choose a JPEG or PNG photo.")
            else:
                st.subheader("Your photo result")
                cover = report.cloud_cover_pct
                if cover is None:
                    text = "There is not enough recognizable sky in this photo to estimate cloud cover. Try a daylight photo showing more sky."
                elif cover == 0:
                    text = "Very little cloud was detected in the visible sky in this photo."
                elif cover == 100:
                    text = "Clouds appear to cover almost all of the visible sky in this photo."
                else:
                    text = f"Clouds appear to cover roughly {cover:.0f}% of the visible sky in this photo."
                st.write(text)
                st.write("This is a rough estimate from a photo. Lighting and bright objects can affect the result. It is not a weather measurement or forecast.")
